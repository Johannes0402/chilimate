import { NextResponse } from "next/server";
import { resolveAuthSecret } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function GET() {
  const authConfigured = Boolean(resolveAuthSecret());
  let database: "ok" | "error" = "ok";
  let detail = "";
  try {
    await sql("select 1 as ok");
    await sql("select count(*)::text as count from users");
  } catch (error) {
    database = "error";
    detail = error instanceof Error ? error.message : "unknown";
  }
  const status = database === "ok" && authConfigured ? 200 : 503;
  return NextResponse.json(
    { ok: status === 200, authConfigured, database, detail: detail || undefined },
    { status },
  );
}
