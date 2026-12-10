import { NextResponse } from "next/server";
import { AuthError, hashPassword, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { jsonSafe } from "@/lib/json";
import { listUsers } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await requireAdmin();
    return NextResponse.json(await listUsers());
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
    await requireAdmin();
    let body: {
      email?: string;
      name?: string;
      role?: "admin" | "member";
      password?: string;
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }
    const email = body.email?.trim().toLowerCase() ?? "";
    const name = body.name?.trim().slice(0, 120) ?? "";
    const password = body.password ?? "";
    if (!email || email.length > 254 || !name || password.length < 8 || password.length > 200) {
      return NextResponse.json(
        { error: "Naam, e-mail en wachtwoord (min. 8 tekens) zijn verplicht." },
        { status: 400 },
      );
    }
    const role = body.role === "admin" ? "admin" : "member";
    const passwordHash = await hashPassword(password);
    const rows = await sql(
      `insert into users (id, email, name, role, password_hash, active, failed_login_count)
       values ($1,$2,$3,$4,$5, true, 0)
       returning id, email, name, role, active, failed_login_count, locked_at, last_seen_at, created_at`,
      [newId(), email, name, role, passwordHash],
    );
    return NextResponse.json(jsonSafe(rows[0] ?? { ok: true }), { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Gebruiker aanmaken mislukt (e-mail bestaat mogelijk al)." },
      { status: 500 },
    );
  }
}
