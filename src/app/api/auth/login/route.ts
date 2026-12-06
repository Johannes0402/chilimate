import { NextResponse } from "next/server";
import {
  accountLockActive,
  clearExpiredLockIfNeeded,
  clearFailedLogins,
  emailLoginThrottleBlocked,
  recordEmailLoginFailure,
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

const GENERIC_FAIL =
  "Inloggen mislukt. Controleer e-mail en wachtwoord, of vraag een admin om vrijgave.";
const LOCKED_FAIL =
  "Dit account is tijdelijk vergrendeld na te veel pogingen. Probeer later opnieuw of vraag een admin.";
const THROTTLE_FAIL =
  "Te veel mislukte pogingen voor dit adres. Wacht even en probeer opnieuw.";

export async function POST(request: Request) {
  try {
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

    if (await emailLoginThrottleBlocked(email)) {
      await recordEmailLoginFailure(email);
      return NextResponse.json({ error: THROTTLE_FAIL, code: "throttled" }, { status: 429 });
    }

    const user = await findUserByEmail(email);

    // Uniform responses for unknown/inactive (no account enumeration).
    if (!user || !user.active) {
      await recordEmailLoginFailure(email);
      return NextResponse.json({ error: GENERIC_FAIL, code: "invalid" }, { status: 401 });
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
      await recordEmailLoginFailure(email);
      return NextResponse.json({ error: LOCKED_FAIL, code: "locked" }, { status: 423 });
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      await recordEmailLoginFailure(email);
      await recordFailedLogin(user.id);
      const after = await findUserByEmail(email);
      if (
        after &&
        accountLockActive(after.locked_at, after.failed_login_count)
      ) {
        return NextResponse.json({ error: LOCKED_FAIL, code: "locked" }, { status: 423 });
      }
      return NextResponse.json({ error: GENERIC_FAIL, code: "invalid" }, { status: 401 });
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
