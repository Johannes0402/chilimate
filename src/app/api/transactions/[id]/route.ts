import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  CATEGORIES,
  parseCurrency,
  toUsd,
  usdMultiplier,
} from "@/lib/format";
import { jsonSafe } from "@/lib/json";
import { CLAIM_REPAYMENT_CATEGORY } from "@/lib/open-community-claims";
import { getFxRates } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";
import type { SessionUser } from "@/lib/types";

type EditBody = {
  amount?: number;
  currency?: string;
  category?: string;
  description?: string;
  funding?: string;
  direction?: string;
  paid_by_name?: string;
  transaction_date?: string;
  dual_investor_ack?: boolean;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const { id } = await context.params;
    let body: {
      status?: "approved" | "rejected";
      reimbursed?: boolean;
      edit?: EditBody;
    };
    try {
      body = await readJsonLimited(request, 8_192);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }

    if (body.edit) {
      return correctTransaction(id, user, body.edit);
    }

    if (user.role !== "admin") {
      return NextResponse.json(
        { error: "Alleen admins mogen dit." },
        { status: 403 },
      );
    }
    const admin = user;

    if (typeof body.reimbursed === "boolean") {
      return markReimbursed(id, admin.id, body.reimbursed);
    }

    if (body.status !== "approved" && body.status !== "rejected") {
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }

    const existing = await sql<{
      created_by: string | null;
      corrected_by: string | null;
      status: string;
    }>(
      `select created_by, corrected_by, status from transactions where id = $1 limit 1`,
      [id],
    );
    const row = existing[0];
    if (!row || row.status !== "pending") {
      return NextResponse.json(
        { error: "Transactie niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    if (
      (row.created_by && row.created_by === admin.id) ||
      (row.corrected_by && row.corrected_by === admin.id)
    ) {
      return NextResponse.json(
        {
          error:
            "Je kunt je eigen boeking of correctie niet goedkeuren of afwijzen. Vraag een andere admin.",
        },
        { status: 403 },
      );
    }

    const rows = await sql(
      `update transactions
       set status = $1, approved_by = $2, approved_at = now()
       where id = $3 and status = 'pending'
         and (created_by is null or created_by <> $2)
         and (corrected_by is null or corrected_by <> $2)
       returning *`,
      [body.status, admin.id, id],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { error: "Transactie niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}

function isDuesMirror(description: string, category: string) {
  return category === "Jaarbijdrage" || description.includes("due:");
}

async function correctTransaction(
  id: string,
  user: SessionUser,
  edit: EditBody,
) {
  const existing = await sql<{
    created_by: string | null;
    status: string;
    category: string;
    description: string;
    claim_id: string | null;
    amount: string;
    currency: string;
    amount_usd: string;
    fx_rate: string;
  }>(
    `select created_by, status, category, description, claim_id,
            amount::text, currency, amount_usd::text, fx_rate::text
     from transactions where id = $1 limit 1`,
    [id],
  );
  const row = existing[0];
  if (!row) {
    return NextResponse.json({ error: "Boeking niet gevonden." }, { status: 404 });
  }
  const isBooker = Boolean(row.created_by && row.created_by === user.id);
  if (user.role !== "admin" && !isBooker) {
    return NextResponse.json(
      { error: "Alleen de boeker of een admin mag deze boeking aanpassen." },
      { status: 403 },
    );
  }
  if (isDuesMirror(row.description, row.category)) {
    return NextResponse.json(
      {
        error:
          "Een geboekte jaarbijdrage pas je aan via Jaarbijdrage, niet in het kasboek.",
      },
      { status: 400 },
    );
  }

  const amount = Number(edit.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { error: "Bedrag moet groter dan 0 zijn." },
      { status: 400 },
    );
  }
  const currency = parseCurrency(edit.currency);
  const funding = edit.funding === "voorgeschoten" ? "voorgeschoten" : "kas";
  const direction = edit.direction === "in" ? "in" : "uit";
  const paidBy = edit.paid_by_name?.trim().slice(0, 120) || "";
  const description = edit.description?.trim().slice(0, 2000) || "";
  const date = edit.transaction_date?.trim() || "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Kies een geldige datum." }, { status: 400 });
  }

  let category = edit.category?.trim() ?? "";
  if (row.claim_id) {
    category = CLAIM_REPAYMENT_CATEGORY;
  } else if (
    !category ||
    category === CLAIM_REPAYMENT_CATEGORY ||
    !(CATEGORIES as readonly string[]).includes(category)
  ) {
    return NextResponse.json({ error: "Kies een categorie." }, { status: 400 });
  }

  const amountChanged =
    Number(row.amount) !== amount || row.currency !== currency;
  let fxRate = Number(row.fx_rate);
  let amountUsd = Number(row.amount_usd);
  if (amountChanged) {
    const rates = await getFxRates({ fresh: true });
    fxRate = usdMultiplier(currency, rates);
    amountUsd = toUsd(amount, currency, rates);
  }
  if (amountUsd > 200 && !edit.dual_investor_ack) {
    return NextResponse.json(
      {
        error:
          "Betalingen boven $200 vereisen bevestiging: goedgekeurd door 2 medeinvesteerders.",
      },
      { status: 400 },
    );
  }

  const rows = await sql(
    `update transactions
     set amount = $2,
         currency = $3,
         fx_rate = $4,
         amount_usd = $5,
         category = $6,
         description = $7,
         funding = $8,
         direction = $9,
         paid_by_name = $10,
         transaction_date = $11,
         status = 'pending',
         approved_by = null,
         approved_at = null,
         reimbursed_at = null,
         reimbursed_by = null,
         corrected_by = $12,
         corrected_at = now()
     where id = $1
     returning *`,
    [
      id,
      amount,
      currency,
      fxRate,
      amountUsd,
      category,
      description,
      funding,
      direction,
      paidBy,
      date,
      user.id,
    ],
  );
  if (!rows[0]) {
    return NextResponse.json({ error: "Aanpassen mislukt." }, { status: 500 });
  }
  return NextResponse.json(jsonSafe(rows[0]));
}

async function markReimbursed(id: string, adminId: string, reimbursed: boolean) {
  const existing = await sql<{
    status: string;
    funding: string;
    direction: string;
    reimbursed_at: string | null;
  }>(
    `select status, funding, direction, reimbursed_at
     from transactions where id = $1 limit 1`,
    [id],
  );
  const row = existing[0];
  if (
    !row ||
    row.status !== "approved" ||
    row.funding !== "voorgeschoten" ||
    row.direction !== "uit"
  ) {
    return NextResponse.json(
      {
        error:
          "Alleen een goedgekeurd voorschot kan als terugbetaald worden afgevinkt.",
      },
      { status: 400 },
    );
  }

  if (reimbursed) {
    if (row.reimbursed_at) {
      return NextResponse.json(
        { error: "Dit voorschot staat al als terugbetaald." },
        { status: 409 },
      );
    }
    const rows = await sql(
      `update transactions
       set reimbursed_at = now(), reimbursed_by = $2
       where id = $1
         and status = 'approved'
         and funding = 'voorgeschoten'
         and direction = 'uit'
         and reimbursed_at is null
       returning *`,
      [id, adminId],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { error: "Afvinken mislukt. Probeer opnieuw." },
        { status: 409 },
      );
    }
    return NextResponse.json(jsonSafe(rows[0]));
  }

  if (!row.reimbursed_at) {
    return NextResponse.json(
      { error: "Dit voorschot staat nog niet als terugbetaald." },
      { status: 409 },
    );
  }
  const rows = await sql(
    `update transactions
     set reimbursed_at = null, reimbursed_by = null
     where id = $1
       and status = 'approved'
       and funding = 'voorgeschoten'
       and direction = 'uit'
       and reimbursed_at is not null
     returning *`,
    [id],
  );
  if (!rows[0]) {
    return NextResponse.json(
      { error: "Terugzetten mislukt. Probeer opnieuw." },
      { status: 409 },
    );
  }
  return NextResponse.json(jsonSafe(rows[0]));
}
