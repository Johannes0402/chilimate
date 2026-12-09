import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const { id } = await context.params;
    if (!id || id.length > 80) {
      return NextResponse.json({ error: "Ongeldige afspraak." }, { status: 400 });
    }

    let body: {
      title?: string;
      body?: string;
      sort_order?: number;
      active?: boolean;
    };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const existing = await sql<{ id: string }>(
      "select id from community_agreements where id = $1 limit 1",
      [id],
    );
    if (!existing[0]) {
      return NextResponse.json({ error: "Afspraak niet gevonden." }, { status: 404 });
    }

    if (typeof body.title === "string") {
      const title = body.title.trim().slice(0, 200);
      if (!title) {
        return NextResponse.json({ error: "Titel mag niet leeg zijn." }, { status: 400 });
      }
      await sql(`update community_agreements set title = $2, updated_at = now() where id = $1`, [
        id,
        title,
      ]);
    }
    if (typeof body.body === "string") {
      await sql(`update community_agreements set body = $2, updated_at = now() where id = $1`, [
        id,
        body.body.trim().slice(0, 8_000),
      ]);
    }
    if (typeof body.sort_order === "number" && Number.isFinite(body.sort_order)) {
      await sql(
        `update community_agreements set sort_order = $2, updated_at = now() where id = $1`,
        [id, body.sort_order],
      );
    }
    if (typeof body.active === "boolean") {
      await sql(
        `update community_agreements set active = $2, updated_at = now() where id = $1`,
        [id, body.active],
      );
    }

    const rows = await sql(`select * from community_agreements where id = $1`, [id]);
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const { id } = await context.params;
    if (!id || id.length > 80) {
      return NextResponse.json({ error: "Ongeldige afspraak." }, { status: 400 });
    }
    const rows = await sql(`delete from community_agreements where id = $1 returning id`, [id]);
    if (!rows[0]) {
      return NextResponse.json({ error: "Afspraak niet gevonden." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Verwijderen mislukt." }, { status: 500 });
  }
}
