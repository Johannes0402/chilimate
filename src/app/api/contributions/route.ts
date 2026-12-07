import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseCurrency, toUsd } from "@/lib/format";
import { newId } from "@/lib/ids";
import { getFxRates } from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const body = (await request.json()) as {
      investor_id?: string;
      amount?: number;
      currency?: "USD" | "EUR" | "NIO";
      contributed_on?: string;
      note?: string;
    };
    const amount = Number(body.amount);
    if (!body.investor_id || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Investeerder en bedrag zijn verplicht." }, { status: 400 });
    }
    const currency = parseCurrency(body.currency);
    const rates = await getFxRates({ fresh: true });
    const rows = await sql(
      `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
       values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [
        newId(),
        body.investor_id,
        amount,
        currency,
        toUsd(amount, currency, rates),
        body.contributed_on || new Date().toISOString().slice(0, 10),
        body.note?.trim() ?? "",
      ],
    );
    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Inleg opslaan mislukt." }, { status: 500 });
  }
}
