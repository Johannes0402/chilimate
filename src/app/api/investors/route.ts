import { NextResponse } from "next/server";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { listInvestors } from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";
import { parseCurrency, toUsd } from "@/lib/format";
import { newId } from "@/lib/ids";
import { getFxRates } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

export async function GET() {
  try {
    await requireUser();
    return NextResponse.json(await listInvestors());
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdmin();
    let body: {
      display_name?: string;
      target_usd?: number;
      notes?: string;
      contribution_amount?: number;
      contribution_currency?: "USD" | "EUR" | "NIO";
      contribution_note?: string;
    };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const name = body.display_name?.trim().slice(0, 120);
    if (!name) {
      return NextResponse.json({ error: "Naam is verplicht." }, { status: 400 });
    }
    const target = Number(body.target_usd ?? 11000);
    if (!Number.isFinite(target) || target < 0 || target > 1_000_000_000) {
      return NextResponse.json({ error: "Ongeldige target." }, { status: 400 });
    }
    const investorId = newId();
    const rows = await sql(
      `insert into investors (id, display_name, target_usd, notes, sort_order)
       values ($1, $2, $3, $4, coalesce((select max(sort_order)+1 from investors), 1))
       returning *`,
      [investorId, name, target, (body.notes?.trim() ?? "").slice(0, 2000)],
    );
    const investor = rows[0] as { id: string };
    const contributionAmount = Number(body.contribution_amount || 0);
    if (Number.isFinite(contributionAmount) && contributionAmount > 0) {
      if (contributionAmount > 1_000_000_000) {
        return NextResponse.json({ error: "Inlegbedrag is te groot." }, { status: 400 });
      }
      const currency = parseCurrency(body.contribution_currency);
      const rates = await getFxRates({ fresh: true });
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1,$2,$3,$4,$5, current_date, $6)`,
        [
          newId(),
          investor.id,
          contributionAmount,
          currency,
          toUsd(contributionAmount, currency, rates),
          (body.contribution_note?.trim() ?? "Inleg").slice(0, 500),
        ],
      );
    }
    return NextResponse.json(investor, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}
