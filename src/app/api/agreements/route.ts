import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { listAgreements } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const rows = await listAgreements({
      includeInactive: user.role === "admin",
    });
    return NextResponse.json(rows);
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
    let body: { title?: string; body?: string; sort_order?: number };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const title = body.title?.trim().slice(0, 200);
    const text = (body.body?.trim() ?? "").slice(0, 8_000);
    if (!title) {
      return NextResponse.json({ error: "Titel is verplicht." }, { status: 400 });
    }
    const sortOrder = Number.isFinite(Number(body.sort_order))
      ? Number(body.sort_order)
      : undefined;
    const rows = await sql(
      `insert into community_agreements (id, title, body, sort_order, created_by)
       values (
         $1, $2, $3,
         coalesce($4, (select coalesce(max(sort_order), 0) + 10 from community_agreements)),
         $5
       )
       returning *`,
      [newId(), title, text, sortOrder ?? null, admin.id],
    );
    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}
