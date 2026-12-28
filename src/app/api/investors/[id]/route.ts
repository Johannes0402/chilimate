import { NextResponse } from "next/server";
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
      return NextResponse.json({ error: "Ongeldige investeerder." }, { status: 400 });
    }

    let body: {
      active?: boolean;
      notes?: string;
      display_name?: string;
      target_usd?: number;
      target_eur?: number | null;
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const existing = await sql<{ id: string; active: boolean }>(
      "select id, active from investors where id = $1 limit 1",
      [id],
    );
    if (!existing[0]) {
      return NextResponse.json({ error: "Investeerder niet gevonden." }, { status: 404 });
    }

    if (typeof body.active === "boolean") {
      await sql(`update investors set active = $2 where id = $1`, [id, body.active]);
    }
    if (typeof body.notes === "string") {
      await sql(`update investors set notes = $2 where id = $1`, [
        id,
        body.notes.trim().slice(0, 2000),
      ]);
    }
    if (typeof body.display_name === "string" && body.display_name.trim()) {
      await sql(`update investors set display_name = $2 where id = $1`, [
        id,
        body.display_name.trim().slice(0, 120),
      ]);
    }
    if (typeof body.target_usd === "number" && Number.isFinite(body.target_usd)) {
      if (body.target_usd < 0 || body.target_usd > 1_000_000_000) {
        return NextResponse.json({ error: "Ongeldige target." }, { status: 400 });
      }
      await sql(`update investors set target_usd = $2, target_eur = $2 where id = $1`, [
        id,
        body.target_usd,
      ]);
    }
    if (body.target_eur === null) {
      await sql(`update investors set target_eur = null where id = $1`, [id]);
    } else if (typeof body.target_eur === "number" && Number.isFinite(body.target_eur)) {
      if (body.target_eur < 0 || body.target_eur > 1_000_000_000) {
        return NextResponse.json({ error: "Ongeldige EUR-target." }, { status: 400 });
      }
      await sql(`update investors set target_eur = $2, target_usd = $2 where id = $1`, [
        id,
        body.target_eur,
      ]);
    }

    const rows = await sql(
      `select i.*, coalesce(sum(c.amount_usd), 0)::text as contributed_usd
       from investors i
       left join contributions c on c.investor_id = i.id
       where i.id = $1
       group by i.id`,
      [id],
    );
    return NextResponse.json(rows[0]);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}
