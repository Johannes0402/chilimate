import { NextResponse } from "next/server";
import {
  AuthError,
  countUsers,
  createSessionToken,
  findUserByEmail,
  resolveAuthSecret,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ensureSeeded } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "Server is nog niet geconfigureerd." },
        { status: 503 },
      );
    }

    if ((await countUsers()) === 0) {
      return NextResponse.json(
        { error: "Eerst setup afronden.", needsSetup: true },
        { status: 409 },
      );
    }

    const body = (await request.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    if (!email || !password) {
      return NextResponse.json(
        { error: "Vul e-mail en wachtwoord in." },
        { status: 400 },
      );
    }

    const limited = consumeRateLimit(`login:${email}`, 8, 15 * 60 * 1000);
    if (!limited.ok) {
      return NextResponse.json(
        { error: `Te veel pogingen. Probeer over ${limited.retryAfterSec}s.` },
        { status: 429 },
      );
    }

    const user = await findUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return NextResponse.json(
        { error: "Onjuiste inloggegevens." },
        { status: 401 },
      );
    }
    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    await setSessionCookie(token);
    return NextResponse.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: "Inloggen mislukt. Probeer opnieuw." },
      { status: 500 },
    );
  }
}
