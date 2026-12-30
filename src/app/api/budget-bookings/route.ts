import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import {
  ensureLocalFinanceAdmins,
  isFinanceAdmin,
  listBudgetBookings,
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
      pot_id?: string;
      direction?: string;
      amount_eur?: number;
      description?: string;
      booking_date?: string;
    };
    try {
      body = (await readJsonLimited(request, 8_192)) as typeof body;
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige boeking." }, { status: 400 });
    }

    const potId = body.pot_id?.trim() ?? "";
    const direction = body.direction === "af" ? "af" : body.direction === "bij" ? "bij" : "";
    const amount = Number(body.amount_eur);
    const description = body.description?.trim().slice(0, 500) ?? "";
    const date = body.booking_date?.trim() || new Date().toISOString().slice(0, 10);
    if (!potId || !direction) {
      return NextResponse.json({ error: "Kies een potje en bij of af." }, { status: 400 });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "Vul een geldige datum in." }, { status: 400 });
    }

    const pot = await sql<{ id: string }>(
      "select id from budget_pots where id = $1 limit 1",
      [potId],
    );
    if (!pot[0]) {
      return NextResponse.json({ error: "Onbekend budgetpotje." }, { status: 400 });
    }

    const id = newId();
    const rows = await sql(
      `insert into budget_bookings
        (id, pot_id, direction, amount_eur, description, booking_date, status, created_by)
       values ($1, $2, $3, $4, $5, $6, 'pending', $7)
       returning id, pot_id, direction, amount_eur, description, booking_date, status, created_by, created_at`,
      [id, potId, direction, amount.toFixed(2), description, date, user.id],
    );
    return NextResponse.json(jsonSafe(rows[0]), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Budgetboeking opslaan mislukt." }, { status: 500 });
  }
}
