import { NextResponse } from "next/server";

/** Tiny probe so we can tell when Grok has picked up the migrate cutover build. */
export async function GET() {
  return NextResponse.json({ ok: true, migrate: 3 });
}
