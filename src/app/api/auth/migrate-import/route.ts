import { NextResponse } from "next/server";
import { AuthError, requireAdminOrBootstrapSecret } from "@/lib/auth";
import {
  DATA_DUMP_VERSION,
  importDataDump,
  type DataDump,
} from "@/lib/migrate-data";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

/**
 * Same as /api/admin/data-import, under /api/auth/* for middleware reachability.
 */
export async function POST(request: Request) {
  try {
    await ensureSeeded();
    await requireAdminOrBootstrapSecret(request);

    let body: DataDump;
    try {
      body = await readJsonLimited<DataDump>(request, 25 * 1024 * 1024);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Exportbestand te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige JSON." }, { status: 400 });
    }

    if (!body || body.version !== DATA_DUMP_VERSION || !body.tables) {
      return NextResponse.json(
        { error: `Ongeldige export (verwacht version ${DATA_DUMP_VERSION}).` },
        { status: 400 },
      );
    }

    const result = await importDataDump(body);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("migrate-import failed", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Import mislukt.",
      },
      { status: 500 },
    );
  }
}
