import { NextResponse } from "next/server";
import { AuthError, hashPassword, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { listUsers } from "@/lib/queries";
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
    const body = (await request.json()) as {
      email?: string;
      name?: string;
      role?: "admin" | "member";
      password?: string;
    };
    const email = body.email?.trim().toLowerCase();
    const name = body.name?.trim();
    const password = body.password ?? "";
    if (!email || !name || password.length < 8) {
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
       returning id, email, name, role, active, failed_login_count, locked_at, created_at`,
      [newId(), email, name, role, passwordHash],
    );
    // Dates from pg must be JSON-safe; an empty 201 also used to trip the client parser.
    return NextResponse.json(JSON.parse(JSON.stringify(rows[0] ?? { ok: true })), {
      status: 201,
    });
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
