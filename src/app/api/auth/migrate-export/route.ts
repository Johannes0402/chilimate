import { NextResponse } from "next/server";
import { AuthError, requireAdminOrBootstrapSecret } from "@/lib/auth";
import { exportDataDump } from "@/lib/migrate-data";
import { ensureSeeded } from "@/lib/seed";

/**
 * Same as /api/admin/data-export, but under /api/auth/* so middleware
 * always treats it as public (migrate-export-v2) (needed on hosts where edge Secrets are missing).
 */
export async function GET(request: Request) {
  try {
    await ensureSeeded();
    await requireAdminOrBootstrapSecret(request);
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
    console.error("migrate-export failed", error);
    return NextResponse.json({ error: "Export mislukt." }, { status: 500 });
  }
}
