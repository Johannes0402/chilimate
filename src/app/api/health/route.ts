import { NextResponse } from "next/server";
import { resolveAuthSecret } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET() {
  const authConfigured = Boolean(resolveAuthSecret());
  let database: "ok" | "error" = "ok";
  try {
    await sql("select 1 as ok");
    await sql("select count(*)::text as count from users");
  } catch {
    database = "error";
  }
  const status = database === "ok" && authConfigured ? 200 : 503;
  return NextResponse.json(
    { ok: status === 200, authConfigured, database },
    { status },
  );
}
