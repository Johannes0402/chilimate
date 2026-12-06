import { NextResponse } from "next/server";
import { countUsers, resolveAuthSecret } from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await ensureSeeded();
    const users = await countUsers();
    return NextResponse.json({
      needsSetup: users === 0,
      authConfigured: Boolean(resolveAuthSecret()),
    });
  } catch {
    return NextResponse.json(
      { needsSetup: true, authConfigured: Boolean(resolveAuthSecret()) },
      { status: 200 },
    );
  }
}
