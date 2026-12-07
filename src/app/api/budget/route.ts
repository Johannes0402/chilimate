import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { listBudgetItems } from "@/lib/queries";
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
    const body = (await request.json()) as {
      year?: number;
      label?: string;
      planned_usd?: number;
    };
    const year = Number(body.year);
    const label = body.label?.trim();
    const planned = Number(body.planned_usd ?? 0);
    if (!year || !label) {
      return NextResponse.json({ error: "Jaar en label zijn verplicht." }, { status: 400 });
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
