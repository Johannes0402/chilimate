import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import {
  approvedPotBalance,
  ensureLocalFinanceAdmins,
  isFinanceAdmin,
} from "@/lib/budget-pots";
import { sql } from "@/lib/db";
import { jsonSafe } from "@/lib/json";
import { num } from "@/lib/format";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    await ensureLocalFinanceAdmins();
    if (!(await isFinanceAdmin(user.id))) {
      return NextResponse.json(
        { error: "Alleen de financiële admin kan een budgetboeking keuren." },
        { status: 403 },
      );
    }

    const { id } = await context.params;
    let body: { status?: string };
    try {
      body = (await readJsonLimited(request, 2_048)) as { status?: string };
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige keuring." }, { status: 400 });
    }
    if (body.status !== "approved" && body.status !== "rejected") {
      return NextResponse.json({ error: "Kies goedkeuren of afwijzen." }, { status: 400 });
    }

    const existing = await sql<{
      created_by: string | null;
      status: string;
      pot_id: string;
      direction: "bij" | "af";
      amount_eur: string;
    }>(
      `select created_by, status, pot_id, direction, amount_eur
       from budget_bookings where id = $1 limit 1`,
      [id],
    );
    const row = existing[0];
    if (!row || row.status !== "pending") {
      return NextResponse.json(
        { error: "Boeking niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    if (row.created_by && row.created_by === user.id) {
      return NextResponse.json(
        { error: "Je kunt je eigen budgetboeking niet goedkeuren. Vraag de andere financiële admin." },
        { status: 403 },
      );
    }

    if (body.status === "approved" && row.direction === "af") {
      const balance = await approvedPotBalance(row.pot_id);
      if (balance < num(row.amount_eur)) {
        return NextResponse.json(
          { error: "Dit potje heeft niet genoeg saldo voor deze afboeking." },
          { status: 400 },
        );
      }
    }

    const rows = await sql(
      `update budget_bookings
       set status = $1, approved_by = $2, approved_at = now()
       where id = $3 and status = 'pending'
         and (created_by is null or created_by <> $2)
       returning id, status, approved_by, approved_at`,
      [body.status, user.id, id],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { error: "Boeking niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return NextResponse.json({ error: "Keuring mislukt." }, { status: 500 });
  }
}
