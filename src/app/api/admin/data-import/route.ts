import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import {
  DATA_DUMP_VERSION,
  importDataDump,
  type DataDump,
} from "@/lib/migrate-data";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import { BodyTooLargeError, clientIp, readJsonLimited } from "@/lib/request-meta";
import { sql } from "@/lib/db";
import { ensureSeeded } from "@/lib/seed";

const CONFIRM_PHRASE = "VERVANG-ALLES";

type ImportBody = DataDump & { confirm?: string };

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();

    const ip = clientIp(request);
    const limited = await consumePersistentRateLimit(
      `admin-import:${hashRateLimitPart(admin.id)}:${hashRateLimitPart(ip)}`,
      3,
      60 * 60 * 1000,
    );
    if (!limited.ok) {
      return NextResponse.json(
        {
          error: `Te veel importpogingen. Probeer over ${limited.retryAfterSec}s.`,
        },
        { status: 429 },
      );
    }

    let body: ImportBody;
    try {
      body = await readJsonLimited<ImportBody>(request, 25 * 1024 * 1024);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Exportbestand te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige JSON." }, { status: 400 });
    }

    if (body?.confirm !== CONFIRM_PHRASE) {
      return NextResponse.json(
        {
          error: `Bevestig destructieve import met confirm: "${CONFIRM_PHRASE}".`,
        },
        { status: 400 },
      );
    }

    if (!body || body.version !== DATA_DUMP_VERSION || !body.tables) {
      return NextResponse.json(
        { error: `Ongeldige export (verwacht version ${DATA_DUMP_VERSION}).` },
        { status: 400 },
      );
    }

    const result = await importDataDump(body);

    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [
        `audit:data_import:${Date.now()}`,
        JSON.stringify({
          at: new Date().toISOString(),
          by: admin.email,
          tables: Object.keys(body.tables ?? {}),
        }).slice(0, 2000),
      ],
    );

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("data-import failed", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Import mislukt.",
      },
      { status: 500 },
    );
  }
}
