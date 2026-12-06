import { NextResponse } from "next/server";
import {
  accountLockActive,
  clearExpiredLockIfNeeded,
  clearFailedLogins,
  globalLoginThrottleBlocked,
  recordFailedLogin,
  recordGlobalLoginFailure,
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

const GENERIC_FAIL =
  "Inloggen mislukt. Controleer je gegevens of vraag een admin om vrijgave/reset.";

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

    if (await globalLoginThrottleBlocked()) {
      await recordGlobalLoginFailure();
      return NextResponse.json({ error: GENERIC_FAIL }, { status: 401 });
    }

    const user = await findUserByEmail(email);

    // Uniform responses: no account enumeration / lockout signaling.
    if (!user || !user.active) {
      await recordGlobalLoginFailure();
      return NextResponse.json({ error: GENERIC_FAIL }, { status: 401 });
    }

    await clearExpiredLockIfNeeded(
      user.id,
      user.locked_at,
      user.failed_login_count,
    );
    const fresh = await findUserByEmail(email);
    if (
      fresh &&
      accountLockActive(fresh.locked_at, fresh.failed_login_count)
    ) {
      await recordGlobalLoginFailure();
      return NextResponse.json({ error: GENERIC_FAIL }, { status: 401 });
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      const global = await recordGlobalLoginFailure();
      // Only escalate account lockout while under the global abuse ceiling.
      if (!global.locked) {
        await recordFailedLogin(user.id);
      }
      return NextResponse.json({ error: GENERIC_FAIL }, { status: 401 });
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
