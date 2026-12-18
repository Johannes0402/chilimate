import { NextResponse } from "next/server";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { RECEIPT_MAX_BYTES } from "@/lib/receipts";
import {
  BodyTooLargeError,
  contentLengthTooLarge,
  requestWithLimitedBody,
} from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";
import {
  isVaultKind,
  isVaultUnlocked,
  listVaultDocuments,
  parseVaultFile,
} from "@/lib/vault";

const MAX_BODY = RECEIPT_MAX_BYTES + 256 * 1024;

export async function GET() {
  try {
    const user = await requireUser();
    if (!(await isVaultUnlocked(user.id))) {
      return NextResponse.json({ error: "De kluis is dicht." }, { status: 403 });
    }
    return NextResponse.json(await listVaultDocuments());
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    if (!(await isVaultUnlocked(admin.id))) {
      return NextResponse.json({ error: "De kluis is dicht." }, { status: 403 });
    }
    if (contentLengthTooLarge(request, MAX_BODY)) {
      return NextResponse.json(
        { error: "Een PDF mag maximaal 4 MB zijn. Een foto moet na verkleinen binnen 4 MB vallen." },
        { status: 413 },
      );
    }

    let form: FormData;
    try {
      const limited = await requestWithLimitedBody(request, MAX_BODY);
      form = await limited.formData();
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json(
          { error: "Een PDF mag maximaal 4 MB zijn. Een foto moet na verkleinen binnen 4 MB vallen." },
          { status: 413 },
        );
      }
      return NextResponse.json({ error: "Ongeldige upload." }, { status: 400 });
    }
    const title = String(form.get("title") ?? "").trim().slice(0, 200);
    const kind = String(form.get("kind") ?? "");
    const file = form.get("file");
    if (!title) {
      return NextResponse.json({ error: "Titel is verplicht." }, { status: 400 });
    }
    if (!isVaultKind(kind)) {
      return NextResponse.json({ error: "Kies een soort document." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Kies een PDF of foto." }, { status: 400 });
    }
    const parsed = await parseVaultFile(file);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const id = newId();
    await sql(
      `insert into vault_documents
        (id, title, kind, filename, mime_type, data, size_bytes, uploaded_by)
       values ($1::text, $2::text, $3::text, $4::text, $5::text, $6::bytea, $7::int, $8::text)`,
      [
        id,
        title,
        kind,
        parsed.filename,
        parsed.mime,
        parsed.buffer,
        parsed.size,
        admin.id,
      ],
    );
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("vault upload failed", error);
    return NextResponse.json({ error: "Uploaden mislukt." }, { status: 500 });
  }
}
