import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseCurrency, toUsd } from "@/lib/format";
import { newId } from "@/lib/ids";
import { getFxRates } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    let body: {
      investor_id?: string;
      amount?: number;
      currency?: "USD" | "EUR" | "NIO";
      contributed_on?: string;
      note?: string;
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const amount = Number(body.amount);
    const investorId = body.investor_id?.trim() ?? "";
    if (!investorId || investorId.length > 80 || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Investeerder en bedrag zijn verplicht." }, { status: 400 });
    }
    if (amount > 1_000_000_000) {
      return NextResponse.json({ error: "Bedrag is te groot." }, { status: 400 });
    }
    const currency = body.currency == null ? "EUR" : parseCurrency(body.currency);
    const rates = await getFxRates({ fresh: true });
    const rows = await sql(
      `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
       values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [
        newId(),
        investorId,
        amount,
        currency,
        toUsd(amount, currency, rates),
        (body.contributed_on || new Date().toISOString().slice(0, 10)).slice(0, 32),
        (body.note?.trim() ?? "").slice(0, 500),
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
