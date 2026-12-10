import { NextResponse } from "next/server";
import { jsonSafe } from "@/lib/json";
import {
  cancelPendingPasswordResets,
  unlockUser,
} from "@/lib/account-security";
import {
  AuthError,
  bumpSessionEpoch,
  hashPassword,
  requireAdmin,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;
    let body: {
      role?: "admin" | "member";
      active?: boolean;
      unlock?: boolean;
      password?: string;
      name?: string;
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const existing = await sql<{
      id: string;
      role: string;
      active: boolean;
    }>("select id, role, active from users where id = $1 limit 1", [id]);
    const user = existing[0];
    if (!user) {
      return NextResponse.json({ error: "Gebruiker niet gevonden." }, { status: 404 });
    }

    if (body.unlock) {
      await unlockUser(id);
    }

    if (typeof body.active === "boolean") {
      if (id === admin.id && body.active === false) {
        return NextResponse.json(
          { error: "Je kunt jezelf niet deactiveren." },
          { status: 400 },
        );
      }
      await sql(`update users set active = $2 where id = $1`, [id, body.active]);
      if (!body.active) {
        await cancelPendingPasswordResets(id);
        await bumpSessionEpoch(id);
      }
    }

    if (body.role === "admin" || body.role === "member") {
      if (id === admin.id && body.role !== "admin") {
        return NextResponse.json(
          { error: "Je kunt je eigen admin-rol niet intrekken." },
          { status: 400 },
        );
      }
      await sql(`update users set role = $2 where id = $1`, [id, body.role]);
      await bumpSessionEpoch(id);
    }

    if (typeof body.name === "string" && body.name.trim()) {
      await sql(`update users set name = $2 where id = $1`, [
        id,
        body.name.trim().slice(0, 120),
      ]);
    }

    if (typeof body.password === "string" && body.password.length > 0) {
      if (id === admin.id) {
        return NextResponse.json(
          { error: "Je kunt je eigen wachtwoord hier niet wijzigen." },
          { status: 400 },
        );
      }
      if (body.password.length < 8 || body.password.length > 200) {
        return NextResponse.json(
          { error: "Wachtwoord minstens 8 tekens." },
          { status: 400 },
        );
      }
      const passwordHash = await hashPassword(body.password);
      await sql(`update users set password_hash = $2 where id = $1`, [
        id,
        passwordHash,
      ]);
      await unlockUser(id);
      await bumpSessionEpoch(id);
    }

    const rows = await sql(
      `select id, email, name, role, active, failed_login_count, locked_at,
              last_seen_at, created_at
       from users where id = $1`,
      [id],
    );
    return NextResponse.json(jsonSafe(rows[0]));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Bijwerken mislukt." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Ctx) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;
    if (id === admin.id) {
      return NextResponse.json(
        { error: "Je kunt jezelf niet verwijderen." },
        { status: 400 },
      );
    }
    await bumpSessionEpoch(id);
    await sql(`delete from users where id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Verwijderen mislukt." }, { status: 500 });
  }
}
