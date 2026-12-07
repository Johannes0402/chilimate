import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import {
  communityDueStatus,
  getCommunityDueSettings,
  listCommunityDues,
} from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";

export async function GET(request: Request) {
  try {
    await ensureSeeded();
    await requireUser();
    const yearParam = new URL(request.url).searchParams.get("year");
    const { startYear, annualDueUsd } = await getCommunityDueSettings();
    const year = Number(yearParam ?? startYear);
    const status = await communityDueStatus(year);
    const payments = await listCommunityDues(year);
    return NextResponse.json({
      year,
      startYear,
      annualDueUsd,
      monthlyDueUsd: annualDueUsd / 12,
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
    const body = (await request.json()) as {
      investor_id?: string;
      year?: number;
      amount_usd?: number;
      paid_on?: string;
      period_label?: string;
      note?: string;
      mode?: "month" | "year" | "custom";
    };

    const { annualDueUsd, startYear } = await getCommunityDueSettings();
    const year = Number(body.year ?? startYear);
    if (!body.investor_id || year < startYear) {
      return NextResponse.json(
        { error: `Kies een investeerder en een jaar vanaf ${startYear}.` },
        { status: 400 },
      );
    }

    let amount = Number(body.amount_usd);
    let period = body.period_label?.trim() || "custom";
    if (body.mode === "year") {
      amount = annualDueUsd;
      period = "jaar";
    } else if (body.mode === "month") {
      amount = annualDueUsd / 12;
      period = body.period_label?.trim() || `maand`;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Bedrag moet groter dan 0 zijn." }, { status: 400 });
    }

    const rows = await sql(
      `insert into community_dues
        (id, investor_id, year, amount_usd, paid_on, period_label, note, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8)
       returning *`,
      [
        newId(),
        body.investor_id,
        year,
        amount,
        body.paid_on || new Date().toISOString().slice(0, 10),
        period,
        body.note?.trim() ?? "",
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
