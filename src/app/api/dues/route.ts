import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { toUsd, usdMultiplier } from "@/lib/format";
import { newId } from "@/lib/ids";
import {
  communityDueStatus,
  getCommunityDueSettings,
  getFxRates,
  listCommunityDues,
} from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET(request: Request) {
  try {
    await ensureSeeded();
    await requireUser();
    const yearParam = new URL(request.url).searchParams.get("year");
    const { startYear, annualDueEur, annualDueUsd, fx } =
      await getCommunityDueSettings();
    const year = Number(yearParam ?? startYear);
    const status = await communityDueStatus(year);
    const payments = await listCommunityDues(year);
    return NextResponse.json({
      year,
      startYear,
      annualDueEur,
      annualDueUsd,
      monthlyDueEur: annualDueEur / 12,
      monthlyDueUsd: annualDueUsd / 12,
      fx,
      status,
      payments,
    });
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
    const admin = await requireAdmin();
    let body: {
      investor_id?: string;
      year?: number;
      amount_eur?: number;
      amount_usd?: number;
      paid_on?: string;
      period_label?: string;
      note?: string;
      mode?: "month" | "year" | "custom";
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const { annualDueEur, startYear } = await getCommunityDueSettings();
    const rates = await getFxRates({ fresh: true });
    const year = Number(body.year ?? startYear);
    const investorId = body.investor_id?.trim() ?? "";
    if (!investorId || investorId.length > 80 || year < startYear) {
      return NextResponse.json(
        { error: `Kies een investeerder en een jaar vanaf ${startYear}.` },
        { status: 400 },
      );
    }

    let amountEur = Number(body.amount_eur ?? body.amount_usd);
    let period = (body.period_label?.trim() || "custom").slice(0, 80);
    if (body.mode === "year") {
      amountEur = annualDueEur;
      period = "jaar";
    } else if (body.mode === "month") {
      amountEur = annualDueEur / 12;
      period = (body.period_label?.trim() || `maand`).slice(0, 80);
    }

    if (!Number.isFinite(amountEur) || amountEur <= 0 || amountEur > 1_000_000_000) {
      return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
    }

    const amountUsd = toUsd(amountEur, "EUR", rates);
    const paidOn = (body.paid_on || new Date().toISOString().slice(0, 10)).slice(
      0,
      32,
    );
    const note = (body.note?.trim() ?? "").slice(0, 500);
    const dueId = newId();

    const investor = await sql<{ display_name: string }>(
      `select display_name from investors where id = $1 limit 1`,
      [investorId],
    );
    const investorName = investor[0]?.display_name?.trim() || "Investeerder";

    const rows = await sql(
      `insert into community_dues
        (id, investor_id, year, amount_usd, amount_eur, paid_on, period_label, note, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       returning *`,
      [
        dueId,
        investorId,
        year,
        amountUsd,
        amountEur,
        paidOn,
        period,
        note,
        admin.id,
      ],
    );

    // Mirror into kasboek so maand-/jaarbijdrage the kasstand raises.
    const fx = usdMultiplier("EUR", rates);
    const periodLabel = period === "jaar" ? `jaar ${year}` : `${period} ${year}`;
    await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description,
         funding, direction, status, paid_by_name, transaction_date,
         created_by, approved_by, approved_at)
       values ($1,$2,'EUR',$3,$4,$5,$6,'kas','in','approved',$7,$8,$9,$9,now())`,
      [
        newId(),
        amountEur,
        fx,
        amountUsd,
        "Jaarbijdrage",
        `Community-bijdrage ${periodLabel} · ${investorName}${note ? ` · ${note}` : ""} · due:${dueId}`,
        investorName,
        paidOn.slice(0, 10),
        admin.id,
      ],
    );

    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Betaling opslaan mislukt." }, { status: 500 });
  }
}
