import { NextResponse } from "next/server";
import {
  countUsers,
  resolveAdminBootstrapPassword,
  resolveAuthSecret,
  resolveSetupBootstrapSecret,
} from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  const setupSecret = resolveSetupBootstrapSecret();
  const bootstrapConfigured =
    Boolean(setupSecret) && Boolean(resolveAdminBootstrapPassword());
  const payload = {
    needsSetup: true as boolean,
    authConfigured: Boolean(resolveAuthSecret()),
    bootstrapConfigured,
    setupCodeLength: setupSecret?.length ?? 0,
  };
  try {
    await ensureSeeded();
    payload.needsSetup = (await countUsers()) === 0;
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(payload);
  }
}
