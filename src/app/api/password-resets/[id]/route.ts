import { NextResponse } from "next/server";
import { unlockUser } from "@/lib/account-security";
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
      action?: "approve" | "reject";
      password?: string;
      note?: string;
    };
    try {
      body = await readJsonLimited(request, 16_384);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige actie." }, { status: 400 });
    }

    const rows = await sql<{
      id: string;
      user_id: string;
      status: string;
    }>(
      `select id, user_id, status from password_reset_requests where id = $1 limit 1`,
      [id],
    );
    const req = rows[0];
    if (!req) {
      return NextResponse.json({ error: "Aanvraag niet gevonden." }, { status: 404 });
    }
    if (req.status !== "pending") {
      return NextResponse.json(
        { error: "Deze aanvraag is al afgehandeld." },
        { status: 409 },
      );
    }

    if (body.action === "reject") {
      await sql(
        `update password_reset_requests
         set status = 'rejected', note = $2, reviewed_by = $3, reviewed_at = now()
         where id = $1`,
        [id, (body.note?.trim() ?? "").slice(0, 500), admin.id],
      );
      return NextResponse.json({ ok: true, status: "rejected" });
    }

    if (body.action !== "approve") {
      return NextResponse.json({ error: "Ongeldige actie." }, { status: 400 });
    }

    const password = body.password ?? "";
    if (password.length < 8 || password.length > 200) {
      return NextResponse.json(
        { error: "Stel een nieuw wachtwoord in (min. 8 tekens)." },
        { status: 400 },
      );
    }

    const target = await sql<{ id: string; active: boolean }>(
      `select id, active from users where id = $1 limit 1`,
      [req.user_id],
    );
    if (!target[0]) {
      return NextResponse.json({ error: "Gebruiker niet gevonden." }, { status: 404 });
    }
    if (!target[0].active) {
      return NextResponse.json(
        { error: "Account is uitgeschakeld. Zet het eerst weer actief." },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(password);
    await sql(`update users set password_hash = $2 where id = $1`, [
      req.user_id,
      passwordHash,
    ]);
    await unlockUser(req.user_id);
    await bumpSessionEpoch(req.user_id);
    await sql(
      `update password_reset_requests
       set status = 'approved', note = $2, reviewed_by = $3, reviewed_at = now()
       where id = $1`,
      [
        id,
        (body.note?.trim() ?? "Goedgekeurd door admin").slice(0, 500),
        admin.id,
      ],
    );

    return NextResponse.json({ ok: true, status: "approved" });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Afhandelen mislukt." }, { status: 500 });
  }
}
