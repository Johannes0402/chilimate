import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { jsonSafe } from "@/lib/json";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;
    let body: { status?: "approved" | "rejected" };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }
    if (body.status !== "approved" && body.status !== "rejected") {
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }

    const existing = await sql<{ created_by: string | null; status: string }>(
      `select created_by, status from transactions where id = $1 limit 1`,
      [id],
    );
    const row = existing[0];
    if (!row || row.status !== "pending") {
      return NextResponse.json(
        { error: "Transactie niet gevonden of al afgehandeld." },
        { status: 404 },
      );
    }
    if (row.created_by && row.created_by === admin.id) {
      return NextResponse.json(
        {
          error:
            "Je kunt je eigen boeking niet goedkeuren of afwijzen. Vraag een andere admin.",
        },
        { status: 403 },
      );
    }

    const rows = await sql(
      `update transactions
       set status = $1, approved_by = $2, approved_at = now()
       where id = $3 and status = 'pending'
         and (created_by is null or created_by <> $2)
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
