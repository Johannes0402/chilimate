import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import {
  ensureLocalFinanceAdmins,
  isFinanceAdmin,
  defaultContributionMonth,
  isContributionMonth,
  listBudgetBookings,
  listBudgetPots,
  splitAcrossPots,
} from "@/lib/budget-pots";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { jsonSafe } from "@/lib/json";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await ensureSeeded();
    await requireUser();
    await ensureLocalFinanceAdmins();
    return NextResponse.json(jsonSafe(await listBudgetBookings()));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Kon budgetboekingen niet laden." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    await ensureLocalFinanceAdmins();
    if (!(await isFinanceAdmin(user.id))) {
      return NextResponse.json(
        { error: "Alleen de financiële admin kan een budgetpot bij- of afboeken." },
        { status: 403 },
      );
    }

    let body: {
      kind?: string;
      pot_id?: string;
      investor_id?: string;
      direction?: string;
      amount_eur?: number;
      description?: string;
      booking_date?: string;
      contribution_month?: string;
    };
    try {
      body = (await readJsonLimited(request, 8_192)) as typeof body;
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige boeking." }, { status: 400 });
    }

    const description = body.description?.trim().slice(0, 500) ?? "";
    const date = body.booking_date?.trim() || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Vul een geldige datum in." }, { status: 400 });
    }

    const investorDeposit = body.kind === "investor" || body.direction === "bij";
    if (investorDeposit) {
      const month = (body.contribution_month?.trim() || defaultContributionMonth(date)).slice(0, 7);
      if (!isContributionMonth(month)) {
        return NextResponse.json(
          { error: "Kies een maand van december 2026 tot en met december 2027." },
          { status: 400 },
        );
      }
      return createInvestorDeposit(user.id, body, description, date, month);
    }
    return createPotWithdrawal(user.id, body, description, date);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Budgetboeking opslaan mislukt." }, { status: 500 });
  }
}

async function createInvestorDeposit(
  userId: string,
  body: { investor_id?: string; amount_eur?: number },
  description: string,
  date: string,
  contributionMonth: string,
) {
  const investorId = body.investor_id?.trim() ?? "";
  const amount = Number(body.amount_eur);
  if (!investorId) {
    return NextResponse.json({ error: "Kies een investeerder." }, { status: 400 });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
  }
  const investor = await sql<{ id: string; display_name: string }>(
    `select id, display_name from investors
     where id = $1 and active = true
       and lower(display_name) not like '%nieuwe mensen%'
       and lower(display_name) not like '%open plek%'
     limit 1`,
    [investorId],
  );
  if (!investor[0]) {
    return NextResponse.json({ error: "Onbekende investeerder." }, { status: 400 });
  }

  const pots = await listBudgetPots();
  const split = splitAcrossPots(amount, pots).filter((line) => line.amount_eur > 0);
  if (split.length === 0) {
    return NextResponse.json({ error: "De verdeling over de potjes is leeg." }, { status: 400 });
  }

  const groupId = newId();
  const note =
    description ||
    `Maandbijdrage ${investor[0].display_name}`;
  try {
    for (const line of split) {
      await sql(
        `insert into budget_bookings
          (id, pot_id, direction, amount_eur, description, booking_date, contribution_month, status,
           created_by, approved_by, approved_at, group_id, investor_id, source)
         values ($1, $2, 'bij', $3, $4, $5, $6, 'approved', $7, $7, now(), $8, $9, 'investor')`,
        [
          newId(),
          line.pot_id,
          line.amount_eur.toFixed(2),
          note,
          date,
          `${contributionMonth}-01`,
          userId,
          groupId,
          investorId,
        ],
      );
    }
  } catch (error) {
    await sql("delete from budget_bookings where group_id = $1", [groupId]);
    throw error;
  }

  return NextResponse.json(
    { id: groupId, group_id: groupId, amount_eur: amount.toFixed(2), split },
    { status: 201 },
  );
}

async function createPotWithdrawal(
  userId: string,
  body: { pot_id?: string; amount_eur?: number },
  description: string,
  date: string,
) {
  const potId = body.pot_id?.trim() ?? "";
  const amount = Number(body.amount_eur);
  if (!potId) {
    return NextResponse.json({ error: "Kies een potje." }, { status: 400 });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
  }
  const pot = await sql<{ id: string }>(
    "select id from budget_pots where id = $1 limit 1",
    [potId],
  );
  if (!pot[0]) {
    return NextResponse.json({ error: "Onbekend budgetpotje." }, { status: 400 });
  }

  const rows = await sql(
    `insert into budget_bookings
      (id, pot_id, direction, amount_eur, description, booking_date, status, created_by, source)
     values ($1, $2, 'af', $3, $4, $5, 'pending', $6, 'pot')
     returning id, pot_id, direction, amount_eur, description, booking_date, status, created_by, created_at`,
    [newId(), potId, amount.toFixed(2), description, date, userId],
  );
  return NextResponse.json(jsonSafe(rows[0]), { status: 201 });
}
