import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { exportDataDump } from "@/lib/migrate-data";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await ensureSeeded();
    await requireAdmin();
    const dump = await exportDataDump();
    return NextResponse.json(dump, {
      headers: {
        "Content-Disposition": `attachment; filename="chilimate-export-${dump.exportedAt.slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("data-export failed", error);
    return NextResponse.json({ error: "Export mislukt." }, { status: 500 });
  }
}
