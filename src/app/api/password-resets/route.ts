import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { listPendingPasswordResets } from "@/lib/queries";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(await listPendingPasswordResets());
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}
