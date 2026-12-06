import { NextResponse } from "next/server";
import {
  bumpSessionEpoch,
  clearSessionCookie,
  getSessionUser,
} from "@/lib/auth";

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
  return NextResponse.json({ ok: true });
}
