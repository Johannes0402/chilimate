import { NextResponse } from "next/server";

/** Cutover probe retired — keep 410 so old scripts fail closed. */
export async function GET() {
  return NextResponse.json(
    { error: "Data-migratie-eindpunten zijn uitgeschakeld." },
    { status: 410 },
  );
}
