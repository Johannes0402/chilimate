import { NextResponse } from "next/server";
import {
  countUsers,
  createSessionToken,
  hashPassword,
  resolveAuthSecret,
  setSessionCookie,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ensureSeeded } from "@/lib/seed";

const BOOTSTRAP_ADMINS = [
  { email: "tessafrunt@proton.me", name: "Tessa" },
  { email: "johannes0402@proton.me", name: "Johannes" },
] as const;

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "AUTH_SECRET ontbreekt op de server." },
        { status: 503 },
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const limited = consumeRateLimit(`setup:${ip}`, 5, 30 * 60 * 1000);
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

    const body = (await request.json()) as { password?: string; confirm?: string };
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
    let firstUser: {
      id: string;
      email: string;
      name: string;
      role: "admin";
    } | null = null;

    for (const admin of BOOTSTRAP_ADMINS) {
      const rows = await sql<{
        id: string;
        email: string;
        name: string;
        role: "admin";
      }>(
        `insert into users (email, name, role, password_hash)
         values ($1, $2, 'admin', $3)
         returning id, email, name, role`,
        [admin.email, admin.name, passwordHash],
      );
      firstUser ??= rows[0] ?? null;
    }

    if (!firstUser) {
      return NextResponse.json({ error: "Setup mislukt." }, { status: 500 });
    }

    const token = await createSessionToken(firstUser);
    await setSessionCookie(token);
    return NextResponse.json({ ok: true, user: firstUser });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Setup mislukt." }, { status: 500 });
  }
}
