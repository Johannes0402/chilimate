import { NextResponse } from "next/server";
import { transactionCreateAllowed } from "@/lib/account-security";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseCurrency, toUsd, usdMultiplier } from "@/lib/format";
import { newId } from "@/lib/ids";
import { jsonSafe } from "@/lib/json";
import { RECEIPT_MAX_BYTES, parseReceiptFile, parseReceiptPayload } from "@/lib/receipts";
import { BodyTooLargeError, requestWithLimitedBody } from "@/lib/request-meta";
import {
  CLAIM_REPAYMENT_CATEGORY,
  openCommunityClaimById,
} from "@/lib/open-community-claims";
import { ensureSeeded } from "@/lib/seed";
import { getFxRates, listTransactions } from "@/lib/queries";

/** Multipart overhead + receipt; hard-capped even for chunked uploads. */
const MAX_TX_BODY_BYTES = RECEIPT_MAX_BYTES + 256 * 1024;

export async function GET(request: Request) {
  try {
    await ensureSeeded();
    await requireUser();
    const status = new URL(request.url).searchParams.get("status") ?? undefined;
    const rows = await listTransactions(status || undefined);
    return NextResponse.json(rows);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Kon kasboek niet laden." }, { status: 500 });
  }
}

type TxBody = {
  amount?: number;
  currency?: "USD" | "EUR" | "NIO";
  category?: string;
  description?: string;
  funding?: "kas" | "voorgeschoten";
  direction?: "in" | "uit";
  paid_by_name?: string;
  transaction_date?: string;
  claim_id?: string | null;
  dual_investor_ack?: boolean;
  receipt?: {
    filename?: string;
    mime?: string;
    data_base64?: string;
  };
  receiptFile?: File | null;
};

function truthyFormFlag(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function readTransactionBody(request: Request): Promise<TxBody> {
  const limited = await requestWithLimitedBody(request, MAX_TX_BODY_BYTES);
  const ct = (limited.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("multipart/form-data")) {
    const form = await limited.formData();
    const receipt = form.get("receipt");
    return {
      amount: Number(form.get("amount")),
      currency: String(form.get("currency") || "USD") as TxBody["currency"],
      category: String(form.get("category") || "").slice(0, 80),
      description: String(form.get("description") || "").slice(0, 2000),
      funding: String(form.get("funding") || "kas") as TxBody["funding"],
      direction: String(form.get("direction") || "uit") as TxBody["direction"],
      paid_by_name: String(form.get("paid_by_name") || "").slice(0, 120),
      transaction_date: String(form.get("transaction_date") || "").slice(0, 32),
      claim_id: String(form.get("claim_id") || "").slice(0, 80) || null,
      dual_investor_ack: truthyFormFlag(form.get("dual_investor_ack")),
      receiptFile: receipt instanceof File ? receipt : null,
    };
  }

  // Body already size-capped by requestWithLimitedBody.
  const json = (await limited.json()) as TxBody;
  return {
    ...json,
    category: json.category?.slice(0, 80),
    description: json.description?.slice(0, 2000),
    paid_by_name: json.paid_by_name?.slice(0, 120),
    transaction_date: json.transaction_date?.slice(0, 32),
    claim_id: json.claim_id?.slice(0, 80) || null,
    dual_investor_ack: Boolean(json.dual_investor_ack),
  };
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const user = await requireUser();

    if (!(await transactionCreateAllowed(user.id))) {
      return NextResponse.json(
        { error: "Te veel boekingen in korte tijd. Probeer later opnieuw." },
        { status: 429 },
      );
    }

    let body: TxBody;
    try {
      body = await readTransactionBody(request);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json(
          { error: "Bijlage of verzoek is te groot (max. ca. 4 MB)." },
          { status: 413 },
        );
      }
      return NextResponse.json({ error: "Ongeldige boeking." }, { status: 400 });
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
    }
    const currency = parseCurrency(body.currency);
    let category = body.category?.trim() ?? "";
    const claimIdRaw = body.claim_id?.trim() || "";
    const claim = claimIdRaw ? openCommunityClaimById(claimIdRaw) : null;
    if (claimIdRaw && !claim) {
      return NextResponse.json(
        { error: "Onbekend openstaand community-geld." },
        { status: 400 },
      );
    }
    if (claim) {
      category = CLAIM_REPAYMENT_CATEGORY;
    }
    if (!category) {
      return NextResponse.json({ error: "Kies een categorie." }, { status: 400 });
    }

    const receipt =
      body.receiptFile instanceof File
        ? await parseReceiptFile(body.receiptFile)
        : parseReceiptPayload(body.receipt ?? {});
    if ("error" in receipt) {
      return NextResponse.json({ error: receipt.error }, { status: 400 });
    }

    const funding = body.funding === "voorgeschoten" ? "voorgeschoten" : "kas";
    const direction = body.direction === "in" ? "in" : "uit";
    const rates = await getFxRates({ fresh: true });
    const fx = usdMultiplier(currency, rates);
    const amountUsd = toUsd(amount, currency, rates);
    if (amountUsd > 200 && !body.dual_investor_ack) {
      return NextResponse.json(
        {
          error:
            "Betalingen boven $200 vereisen bevestiging: goedgekeurd door 2 medeinvesteerders.",
        },
        { status: 400 },
      );
    }
    const date = body.transaction_date || new Date().toISOString().slice(0, 10);
    const id = newId();
    const description =
      body.description?.trim() ||
      (claim ? `Afbetaling: ${claim.label}` : "");

    // Always pending — another admin must approve (never the booker via as_approved).
    const rows = await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at, receipt_name, receipt_mime, claim_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'pending',$10,$11,$12,null,null,$13,$14,$15)
       returning id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at, created_at, receipt_name, receipt_mime, claim_id`,
      [
        id,
        amount,
        currency,
        fx,
        amountUsd,
        category,
        description,
        funding,
        direction,
        body.paid_by_name?.trim() || user.name,
        date,
        user.id,
        receipt.filename,
        receipt.mime,
        claim?.id ?? null,
      ],
    );

    await sql(
      `insert into transaction_receipts (transaction_id, filename, mime_type, data, size_bytes)
       values ($1, $2, $3, $4, $5)`,
      [id, receipt.filename, receipt.mime, receipt.buffer, receipt.size],
    );

    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Transactie opslaan mislukt." }, { status: 500 });
  }
}
