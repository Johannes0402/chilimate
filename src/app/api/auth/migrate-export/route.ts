import { NextResponse } from "next/server";
import { AuthError, normalizeSecret } from "@/lib/auth";
import {
  isDataMigrateLocked,
  requireDataMigrateSecret,
} from "@/lib/data-migrate-auth";
import { exportDataDump } from "@/lib/migrate-data";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

async function refuseIfLocked() {
  if (await isDataMigrateLocked()) {
    throw new AuthError(
      "Data-migratie is afgerond en vergrendeld. Dit eindpunt is uitgeschakeld.",
      410,
    );
  }
}

async function runExport(request: Request, bodySecret?: string) {
  await ensureSeeded();
  await refuseIfLocked();
  await requireDataMigrateSecret(request, bodySecret);
  const dump = await exportDataDump();
  return NextResponse.json(dump, {
    headers: {
      "Content-Disposition": `attachment; filename="chilamate-export-${dump.exportedAt.slice(0, 10)}.json"`,
    },
  });
}

/** Header/Bearer only — disabled after cutover lock. */
export async function GET(request: Request) {
  try {
    return await runExport(request);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("migrate-export failed", error);
    return NextResponse.json({ error: "Export mislukt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    let bodySecret = "";
    try {
      const body = await readJsonLimited<{ migrateSecret?: unknown }>(
        request,
        4_096,
      );
      bodySecret = normalizeSecret(
        typeof body.migrateSecret === "string" ? body.migrateSecret : "",
      );
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
    }
    return await runExport(request, bodySecret);
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("migrate-export failed", error);
    return NextResponse.json({ error: "Export mislukt." }, { status: 500 });
  }
}
