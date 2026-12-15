import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { safeDispositionFilename } from "@/lib/receipts";
import { ensureSeeded } from "@/lib/seed";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    await requireUser();
    const { id } = await context.params;
    const rows = await sql<{
      filename: string;
      mime_type: string;
      data: Buffer | Uint8Array | string;
    }>(
      `select filename, mime_type, data
       from transaction_receipts
       where transaction_id = $1
       limit 1`,
      [id],
    );
    const row = rows[0];
    if (!row) {
      return NextResponse.json({ error: "Geen bijlage gevonden." }, { status: 404 });
    }

    let bytes: Uint8Array;
    if (Buffer.isBuffer(row.data)) {
      bytes = row.data;
    } else if (row.data instanceof Uint8Array) {
      bytes = row.data;
    } else if (typeof row.data === "string") {
      // pg/pglite may return hex (\x...) or base64 depending on driver
      const hex = row.data.startsWith("\\x") ? row.data.slice(2) : row.data;
      bytes = Buffer.from(hex, hex.length % 2 === 0 && /^[0-9a-fA-F]+$/.test(hex) ? "hex" : "base64");
    } else {
      bytes = Buffer.from(row.data as ArrayBuffer);
    }

    const filename = safeDispositionFilename(row.filename);
    const mime = (row.mime_type || "application/octet-stream").toLowerCase();
    const isImage = mime.startsWith("image/");
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `${isImage ? "inline" : "attachment"}; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijlage laden mislukt." }, { status: 500 });
  }
}
