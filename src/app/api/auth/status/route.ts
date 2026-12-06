import { NextResponse } from "next/server";
import {
  countUsers,
  resolveAdminBootstrapEmail,
  resolveAdminBootstrapPassword,
  resolveAuthSecret,
  resolveSetupBootstrapSecret,
} from "@/lib/auth";
export async function GET() {
  const bootstrapConfigured =
    Boolean(resolveSetupBootstrapSecret()) &&
    Boolean(resolveAdminBootstrapPassword()) &&
    Boolean(resolveAdminBootstrapEmail());
  const payload = {
    needsSetup: true as boolean,
    authConfigured: Boolean(resolveAuthSecret()),
    bootstrapConfigured,
  };
  try {
    payload.needsSetup = (await countUsers()) === 0;
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(payload);
  }
}
