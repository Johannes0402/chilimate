import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    await requireUser();
    const { id } = await context.params;
    let body: { done?: boolean };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "done is verplicht." }, { status: 400 });
    }
    if (typeof body.done !== "boolean") {
      return NextResponse.json({ error: "done is verplicht." }, { status: 400 });
    }
    const rows = await sql(
      `update action_items set done = $1 where id = $2 returning *`,
      [body.done, id],
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Actiepunt niet gevonden." }, { status: 404 });
    }
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}
