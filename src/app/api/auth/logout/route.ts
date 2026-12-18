import { NextResponse } from "next/server";
import {
  bumpSessionEpoch,
  clearSessionCookie,
  getSessionUser,
} from "@/lib/auth";
import { clearVaultUnlockCookie } from "@/lib/vault";

export async function POST() {
  const user = await getSessionUser();
  if (user) {
    try {
      await bumpSessionEpoch(user.id);
    } catch {
      // Cookie always clears even if settings write fails.
    }
  }
  await clearSessionCookie();
  await clearVaultUnlockCookie();
  return NextResponse.json({ ok: true });
}
