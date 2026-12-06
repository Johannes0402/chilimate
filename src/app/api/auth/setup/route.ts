import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  countUsers,
  createSessionToken,
  hashPassword,
  resolveAuthSecret,
  resolveSetupBootstrapSecret,
  setSessionCookie,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ensureSeeded } from "@/lib/seed";

const BOOTSTRAP_ADMIN = {
  email: "johannes0402@proton.me",
  name: "Johannes",
} as const;

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "Server is nog niet geconfigureerd." },
        { status: 503 },
      );
    }

    const expected = resolveSetupBootstrapSecret();
    if (!expected) {
      return NextResponse.json(
        { error: "Setup is geblokkeerd tot de bootstrap-secret is gezet." },
        { status: 503 },
      );
    }

    const limited = consumeRateLimit("setup:global", 8, 60 * 60 * 1000);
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

    const body = (await request.json()) as {
      password?: string;
      confirm?: string;
      bootstrapSecret?: string;
    };

    const provided = body.bootstrapSecret?.trim() ?? "";
    if (!provided || !secretsEqual(provided, expected)) {
      return NextResponse.json(
        { error: "Ongeldige setup-code." },
        { status: 403 },
      );
    }

    const password = body.password ?? "";
    if (password.length < 10) {
      return NextResponse.json(
        { error: "Kies een wachtwoord van minstens 10 tekens." },
        { status: 400 },
      );
    }
    if (password !== (body.confirm ?? "")) {
      return NextResponse.json(
        { error: "Wachtwoorden komen niet overeen." },
        { status: 400 },
      );
    }

    const passwordHash = await hashPassword(password);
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
      [id, BOOTSTRAP_ADMIN.email, BOOTSTRAP_ADMIN.name, passwordHash],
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
