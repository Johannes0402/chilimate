import { NextResponse } from "next/server";
import { resolveAuthSecret } from "@/lib/auth";
import { probeDatabase } from "@/lib/db";

export async function GET() {
  const authConfigured = Boolean(resolveAuthSecret());
  const probe = await probeDatabase();
  const status = probe.database === "ok" && authConfigured ? 200 : 503;
  return NextResponse.json(
    {
      ok: status === 200,
      authConfigured,
      database: probe.database,
      ...(probe.database === "error"
        ? { stage: probe.stage, code: probe.code }
        : {}),
    },
    { status },
  );
}
