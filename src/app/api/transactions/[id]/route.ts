import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { jsonSafe } from "@/lib/json";
import { ensureSeeded } from "@/lib/seed";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = (await request.json()) as { status?: "approved" | "rejected" };
    if (body.status !== "approved" && body.status !== "rejected") {
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }
    const rows = await sql(
      `update transactions
       set status = $1, approved_by = $2, approved_at = now()
       where id = $3 and status = 'pending'
       returning *`,
      [body.status, admin.id, id],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { error: "Transactie niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}
