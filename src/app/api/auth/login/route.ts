import { NextResponse } from "next/server";
import {
  clearFailedLogins,
  clearLoginThrottle,
  loginThrottleBlocked,
  recordLoginFailure,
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
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  BodyTooLargeError,
  clientIp,
  readJsonLimited,
} from "@/lib/request-meta";

const GENERIC_FAIL =
  "Inloggen mislukt. Controleer e-mail en wachtwoord, of vraag een admin om hulp.";
const THROTTLE_FAIL =
  "Te veel mislukte pogingen. Wacht een kwartier en probeer opnieuw.";

/** Fixed bcrypt hash so unknown emails take the same time as real checks. */
const TIMING_PAD_HASH =
  "$2b$10$NF9d2XGJJFCzMys.uxAw6O0Ylp/U5i803ugSz8N1NSr8dPKKslWu6";

const MAX_LOGIN_BODY_BYTES = 8_192;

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

    const ip = clientIp(request);
    const memLimit = consumeRateLimit(`login:ip:${ip}`, 60, 15 * 60 * 1000);
    if (!memLimit.ok) {
      return NextResponse.json(
        { error: THROTTLE_FAIL, code: "throttled" },
        { status: 429 },
      );
    }

    let body: { email?: string; password?: string };
    try {
      body = await readJsonLimited(request, MAX_LOGIN_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json(
        { error: "Vul e-mail en wachtwoord in." },
        { status: 400 },
      );
    }

    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    if (!email || !password || email.length > 254 || password.length > 200) {
      return NextResponse.json(
        { error: "Vul e-mail en wachtwoord in." },
        { status: 400 },
      );
    }

    if (await loginThrottleBlocked(email, ip)) {
      await recordLoginFailure(email, ip);
      return NextResponse.json(
        { error: THROTTLE_FAIL, code: "throttled" },
        { status: 429 },
      );
    }

    const user = await findUserByEmail(email);
    const hash = user?.active ? user.password_hash : TIMING_PAD_HASH;
    const passwordOk = await verifyPassword(password, hash);

    if (!user || !user.active || !passwordOk) {
      await recordLoginFailure(email, ip);
      return NextResponse.json({ error: GENERIC_FAIL, code: "invalid" }, { status: 401 });
    }

    await clearFailedLogins(user.id);
    await clearLoginThrottle(email, ip);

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
