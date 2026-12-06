import { NextResponse } from "next/server";
import {
  countUsers,
  resolveAdminBootstrapPassword,
  resolveAuthSecret,
  resolveSetupBootstrapSecret,
} from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  const bootstrapConfigured =
    Boolean(resolveSetupBootstrapSecret()) &&
    Boolean(resolveAdminBootstrapPassword());
  try {
    await ensureSeeded();
    const users = await countUsers();
    return NextResponse.json({
      needsSetup: users === 0,
      authConfigured: Boolean(resolveAuthSecret()),
      bootstrapConfigured,
    });
  } catch {
    return NextResponse.json({
      needsSetup: true,
      authConfigured: Boolean(resolveAuthSecret()),
      bootstrapConfigured,
    });
  }
}
