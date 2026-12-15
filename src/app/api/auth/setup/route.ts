import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  countUsers,
  createSessionToken,
  hashPassword,
  normalizeSecret,
  resolveAdminBootstrapEmail,
  resolveAdminBootstrapName,
  resolveAdminBootstrapPassword,
  resolveAuthSecret,
  resolveSetupBootstrapSecret,
  setSessionCookie,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { consumePersistentRateLimit } from "@/lib/persistent-rate-limit";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  try {
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "Server is nog niet geconfigureerd." },
        { status: 503 },
      );
    }

    const expected = resolveSetupBootstrapSecret();
    const adminPassword = resolveAdminBootstrapPassword();
    const adminEmail = resolveAdminBootstrapEmail();
    const adminName = resolveAdminBootstrapName();
    if (!expected || !adminPassword || !adminEmail) {
      return NextResponse.json(
        {
          error:
            "Setup is geblokkeerd tot SETUP_BOOTSTRAP_SECRET, ADMIN_BOOTSTRAP_EMAIL en ADMIN_BOOTSTRAP_PASSWORD gezet zijn.",
        },
        { status: 503 },
      );
    }

    const limited = await consumePersistentRateLimit(
      "setup:global",
      5,
      60 * 60 * 1000,
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: `Te veel pogingen. Probeer over ${limited.retryAfterSec}s.` },
        { status: 429 },
      );
    }

    if ((await countUsers()) > 0) {
      return NextResponse.json(
        { error: "Setup is al afgerond." },
        { status: 409 },
      );
    }

    let body: { bootstrapSecret?: unknown };
    try {
      body = await readJsonLimited(request, 8_192);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige setup-aanvraag." }, { status: 400 });
    }
    const provided = normalizeSecret(
      typeof body.bootstrapSecret === "string" ? body.bootstrapSecret : "",
    );
    if (!provided || !secretsEqual(provided, expected)) {
      return NextResponse.json(
        {
          error:
            "Ongeldige setup-code. Gebruik exact SETUP_BOOTSTRAP_SECRET (niet het admin-wachtwoord).",
        },
        { status: 403 },
      );
    }

    const passwordHash = await hashPassword(adminPassword);
    const id = newId();
    const rows = await sql<{
      id: string;
      email: string;
      name: string;
      role: "admin";
    }>(
      `insert into users (id, email, name, role, password_hash)
       values ($1, $2, $3, 'admin', $4)
       returning id, email, name, role`,
      [id, adminEmail, adminName, passwordHash],
    );
    const firstUser = rows[0];
    if (!firstUser) {
      return NextResponse.json({ error: "Setup mislukt." }, { status: 500 });
    }

    const token = await createSessionToken(firstUser);
    await setSessionCookie(token);
    return NextResponse.json({ ok: true, user: firstUser });
  } catch {
    return NextResponse.json({ error: "Setup mislukt." }, { status: 500 });
  }
}
