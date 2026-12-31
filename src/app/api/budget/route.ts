import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { eurToUsd } from "@/lib/format";
import { getFxRates, listBudgetItems } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await requireUser();
    return NextResponse.json(await listBudgetItems());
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
    let body: { year?: number; label?: string; planned_usd?: number; planned_eur?: number };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const year = Number(body.year);
    const label = body.label?.trim().slice(0, 200);
    const plannedEur = body.planned_eur == null ? null : Number(body.planned_eur);
    const planned =
      plannedEur == null
        ? Number(body.planned_usd ?? 0)
        : eurToUsd(plannedEur, await getFxRates({ fresh: true }));
    if (!year || year < 2000 || year > 2100 || !label) {
      return NextResponse.json({ error: "Jaar en label zijn verplicht." }, { status: 400 });
    }
    if (year === 2027) {
      return NextResponse.json(
        { error: "De begroting 2027 staat vast. Loon bewaker en andere losse posten horen daar niet bij." },
        { status: 400 },
      );
    }
    if (!Number.isFinite(planned) || planned < 0 || planned > 1_000_000_000) {
      return NextResponse.json({ error: "Ongeldig bedrag." }, { status: 400 });
    }
    const rows = await sql(
      `insert into budget_items (id, year, label, planned_usd, sort_order)
       values ($1,$2,$3,$4, coalesce((select max(sort_order)+1 from budget_items where year=$2), 1))
       returning *`,
      [newId(), year, label, planned],
    );
    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}
