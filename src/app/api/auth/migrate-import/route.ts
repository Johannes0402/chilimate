import { NextResponse } from "next/server";
import { AuthError, normalizeSecret } from "@/lib/auth";
import {
  headerHasMigrateSecret,
  lockDataMigrate,
  requireDataMigrateSecret,
} from "@/lib/data-migrate-auth";
import {
  DATA_DUMP_VERSION,
  importDataDump,
  type DataDump,
} from "@/lib/migrate-data";
import {
  BodyTooLargeError,
  contentLengthTooLarge,
  readJsonLimited,
} from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

type ImportBody = DataDump & {
  migrateSecret?: string;
  bootstrapSecret?: string;
};

export async function POST(request: Request) {
  try {
    await ensureSeeded();

    if (contentLengthTooLarge(request, 25 * 1024 * 1024)) {
      return NextResponse.json({ error: "Exportbestand te groot." }, { status: 413 });
    }

    // Prefer header/Bearer auth before buffering the dump.
    if (headerHasMigrateSecret(request)) {
      await requireDataMigrateSecret(request);

      let body: DataDump;
      try {
        body = await readJsonLimited<DataDump>(request, 25 * 1024 * 1024);
      } catch (error) {
        if (error instanceof BodyTooLargeError) {
          return NextResponse.json(
            { error: "Exportbestand te groot." },
            { status: 413 },
          );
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
      await lockDataMigrate();
      return NextResponse.json({ ok: true, locked: true, ...result });
    }

    // Hosts that strip custom headers: secret travels in a capped JSON body.
    let body: ImportBody;
    try {
      body = await readJsonLimited<ImportBody>(request, 25 * 1024 * 1024);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Exportbestand te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige JSON." }, { status: 400 });
    }

    const bodySecret = normalizeSecret(
      typeof body.migrateSecret === "string"
        ? body.migrateSecret
        : typeof body.bootstrapSecret === "string"
          ? body.bootstrapSecret
          : "",
    );
    await requireDataMigrateSecret(request, bodySecret);

    if (!body || body.version !== DATA_DUMP_VERSION || !body.tables) {
      return NextResponse.json(
        { error: `Ongeldige export (verwacht version ${DATA_DUMP_VERSION}).` },
        { status: 400 },
      );
    }

    const result = await importDataDump(body);
    await lockDataMigrate();
    return NextResponse.json({ ok: true, locked: true, ...result });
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
