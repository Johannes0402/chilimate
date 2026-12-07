import { NextResponse } from "next/server";
import {
  AuthError,
  normalizeSecret,
  requireAdminOrBootstrapSecret,
} from "@/lib/auth";
import { exportDataDump } from "@/lib/migrate-data";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

/**
 * Same as /api/admin/data-export, under /api/auth/* (migrate-export-v3).
 * Prefer POST with { bootstrapSecret } — some hosts strip custom headers.
 */
async function runExport(request: Request, bodySecret?: string) {
  await ensureSeeded();
  await requireAdminOrBootstrapSecret(request, bodySecret);
  const dump = await exportDataDump();
  return NextResponse.json(dump, {
    headers: {
      "Content-Disposition": `attachment; filename="chilimate-export-${dump.exportedAt.slice(0, 10)}.json"`,
    },
  });
}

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
      const body = await readJsonLimited<{ bootstrapSecret?: unknown }>(
        request,
        8_192,
      );
      bodySecret = normalizeSecret(
        typeof body.bootstrapSecret === "string" ? body.bootstrapSecret : "",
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
