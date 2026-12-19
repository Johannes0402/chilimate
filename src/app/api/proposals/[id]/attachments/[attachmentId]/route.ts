import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { safeDispositionFilename } from "@/lib/receipts";
import { ensureSeeded } from "@/lib/seed";

type Ctx = { params: Promise<{ id: string; attachmentId: string }> };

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

/** Any logged-in member can open a proposal attachment. */
export async function GET(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    await requireUser();
    const { id, attachmentId } = await context.params;
    const rows = await sql<{
      filename: string;
      mime_type: string;
      data: Buffer | Uint8Array | string;
    }>(
      `select filename, mime_type, data
       from proposal_attachments
       where id = $1::text and proposal_id = $2::text
       limit 1`,
      [attachmentId, id],
    );
    const row = rows[0];
    if (!row) {
      return NextResponse.json({ error: "Bijlage niet gevonden." }, { status: 404 });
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
    console.error("proposal attachment download failed", error);
    return NextResponse.json({ error: "Bijlage laden mislukt." }, { status: 500 });
  }
}
