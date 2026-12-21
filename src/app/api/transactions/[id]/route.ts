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
    let body: { status?: "approved" | "rejected"; reimbursed?: boolean };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige status." }, { status: 400 });
    }

    if (typeof body.reimbursed === "boolean") {
      return markReimbursed(id, admin.id, body.reimbursed);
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

async function markReimbursed(id: string, adminId: string, reimbursed: boolean) {
  const existing = await sql<{
    status: string;
    funding: string;
    direction: string;
    reimbursed_at: string | null;
  }>(
    `select status, funding, direction, reimbursed_at
     from transactions where id = $1 limit 1`,
    [id],
  );
  const row = existing[0];
  if (
    !row ||
    row.status !== "approved" ||
    row.funding !== "voorgeschoten" ||
    row.direction !== "uit"
  ) {
    return NextResponse.json(
      {
        error:
          "Alleen een goedgekeurd voorschot kan als terugbetaald worden afgevinkt.",
      },
      { status: 400 },
    );
  }

  if (reimbursed) {
    if (row.reimbursed_at) {
      return NextResponse.json(
        { error: "Dit voorschot staat al als terugbetaald." },
        { status: 409 },
      );
    }
    const rows = await sql(
      `update transactions
       set reimbursed_at = now(), reimbursed_by = $2
       where id = $1
         and status = 'approved'
         and funding = 'voorgeschoten'
         and direction = 'uit'
         and reimbursed_at is null
       returning *`,
      [id, adminId],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { error: "Afvinken mislukt. Probeer opnieuw." },
        { status: 409 },
      );
    }
    return NextResponse.json(jsonSafe(rows[0]));
  }

  if (!row.reimbursed_at) {
    return NextResponse.json(
      { error: "Dit voorschot staat nog niet als terugbetaald." },
      { status: 409 },
    );
  }
  const rows = await sql(
    `update transactions
     set reimbursed_at = null, reimbursed_by = null
     where id = $1
       and status = 'approved'
       and funding = 'voorgeschoten'
       and direction = 'uit'
       and reimbursed_at is not null
     returning *`,
    [id],
  );
  if (!rows[0]) {
    return NextResponse.json(
      { error: "Terugzetten mislukt. Probeer opnieuw." },
      { status: 409 },
    );
  }
  return NextResponse.json(jsonSafe(rows[0]));
}
