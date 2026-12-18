import { NextResponse } from "next/server";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { safeDispositionFilename } from "@/lib/receipts";
import { ensureSeeded } from "@/lib/seed";
import { isVaultUnlocked } from "@/lib/vault";

type Ctx = { params: Promise<{ id: string }> };

function bytesFromDb(data: Buffer | Uint8Array | string) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (typeof data === "string") {
    const hex = data.startsWith("\\x") ? data.slice(2) : data;
    return Buffer.from(
      hex,
      hex.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hex) ? "hex" : "base64",
    );
  }
  return Buffer.from(data as ArrayBuffer);
}

export async function GET(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    if (!(await isVaultUnlocked(user.id))) {
      return NextResponse.json({ error: "De kluis is dicht." }, { status: 403 });
    }
    const { id } = await context.params;
    const rows = await sql<{
      filename: string;
      mime_type: string;
      data: Buffer | Uint8Array | string;
    }>(
      `select filename, mime_type, data
       from vault_documents
       where id = $1::text
       limit 1`,
      [id],
    );
    const row = rows[0];
    if (!row) {
      return NextResponse.json({ error: "Document niet gevonden." }, { status: 404 });
    }
    const bytes = bytesFromDb(row.data);
    const filename = safeDispositionFilename(row.filename);
    const mime = (row.mime_type || "application/octet-stream").toLowerCase();
    const inline = mime.startsWith("image/") || mime === "application/pdf";
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("vault download failed", error);
    return NextResponse.json({ error: "Document laden mislukt." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    if (!(await isVaultUnlocked(admin.id))) {
      return NextResponse.json({ error: "De kluis is dicht." }, { status: 403 });
    }
    const { id } = await context.params;
    const rows = await sql<{ id: string }>(
      `delete from vault_documents where id = $1::text returning id`,
      [id],
    );
    if (!rows[0]) {
      return NextResponse.json({ error: "Document niet gevonden." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Verwijderen mislukt." }, { status: 500 });
  }
}
