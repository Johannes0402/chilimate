import { NextResponse } from "next/server";
import {
  MAX_FAILED_LOGINS,
  clearFailedLogins,
  recordFailedLogin,
} from "@/lib/account-security";
import {
  AuthError,
  countUsers,
  createSessionToken,
  findUserByEmail,
  resolveAuthSecret,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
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

    const user = await findUserByEmail(email);
    if (!user || !user.active) {
      return NextResponse.json(
        { error: "Onjuiste inloggegevens." },
        { status: 401 },
      );
    }

    if (user.locked_at || user.failed_login_count >= MAX_FAILED_LOGINS) {
      return NextResponse.json(
        {
          error:
            "Account vergrendeld na 5 mislukte pogingen. Vraag een admin om vrijgave.",
          locked: true,
        },
        { status: 423 },
      );
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      const updated = await recordFailedLogin(user.id);
      const locked =
        Boolean(updated?.locked_at) ||
        Number(updated?.failed_login_count ?? 0) >= MAX_FAILED_LOGINS;
      if (locked) {
        return NextResponse.json(
          {
            error:
              "Account vergrendeld na 5 mislukte pogingen. Vraag een admin om vrijgave.",
            locked: true,
          },
          { status: 423 },
        );
      }
      const left =
        MAX_FAILED_LOGINS - Number(updated?.failed_login_count ?? 0);
      return NextResponse.json(
        {
          error: `Onjuiste inloggegevens. Nog ${Math.max(left, 0)} poging(en) vóór vergrendeling.`,
        },
        { status: 401 },
      );
    }

    await clearFailedLogins(user.id);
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
