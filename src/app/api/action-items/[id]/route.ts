import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    await requireUser();
    const { id } = await context.params;
    const body = (await request.json()) as { done?: boolean };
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
