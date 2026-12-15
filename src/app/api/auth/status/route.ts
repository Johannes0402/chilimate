import { NextResponse } from "next/server";
import { countUsers, resolveAuthSecret } from "@/lib/auth";

export async function GET() {
  const payload = {
    needsSetup: false,
    authConfigured: Boolean(resolveAuthSecret()),
  };
  try {
    payload.needsSetup = (await countUsers()) === 0;
  } catch {
    // Keep defaults if DB is briefly unavailable.
  }
  // Do not expose whether bootstrap secrets are present once setup is done.
  return NextResponse.json(payload);
}
