import { createHash, timingSafeEqual } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { sql } from "./db";
import type { Role, SessionUser } from "./types";

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

const COOKIE = "chilimate_session";
const AUTH_KEY_PREFIX = "chilimate-auth-v1:";

/** Trim BOM/quotes/whitespace so Secrets paste matches typed setup-code. */
export function normalizeSecret(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

export function resolveAuthSecret(): string | null {
  const raw = normalizeSecret(process.env.AUTH_SECRET ?? "");
  return raw.length > 0 ? raw : null;
}

/** Always derive a 32-byte HS256 key so short Secrets still work safely. */
export function deriveAuthKey(secret: string): Uint8Array {
  return createHash("sha256").update(`${AUTH_KEY_PREFIX}${secret}`).digest();
}

export function resolveSetupBootstrapSecret(): string | null {
  const raw = normalizeSecret(process.env.SETUP_BOOTSTRAP_SECRET ?? "");
  return raw.length > 0 ? raw : null;
}

export function resolveAdminBootstrapPassword(): string | null {
  const raw = normalizeSecret(process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "");
  return raw.length >= 10 ? raw : null;
}

export function resolveAdminBootstrapEmail(): string | null {
  const raw = normalizeSecret(process.env.ADMIN_BOOTSTRAP_EMAIL ?? "").toLowerCase();
  if (!raw || !raw.includes("@") || raw.length < 5) return null;
  return raw;
}

export function resolveAdminBootstrapName(): string {
  const raw = normalizeSecret(process.env.ADMIN_BOOTSTRAP_NAME ?? "");
  return raw.length >= 2 ? raw : "Admin";
}

function secretKey() {
  const raw = resolveAuthSecret();
  if (!raw) {
    throw new AuthError(
      "AUTH_SECRET ontbreekt. Zet deze secret voordat je inlogt.",
      503,
    );
  }
  return deriveAuthKey(raw);
}

export async function hashPassword(password: string) {
  return hash(password, 10);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash);
}

function sessionEpochKey(userId: string) {
  return `session_epoch:${userId}`;
}

async function currentSessionEpoch(userId: string) {
  const rows = await sql<{ value: string }>(
    "select value from settings where key = $1 limit 1",
    [sessionEpochKey(userId)],
  );
  return Number(rows[0]?.value ?? "0") || 0;
}

export async function bumpSessionEpoch(userId: string) {
  const next = (await currentSessionEpoch(userId)) + 1;
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [sessionEpochKey(userId), String(next)],
  );
  return next;
}

export async function createSessionToken(user: SessionUser) {
  const epoch = await currentSessionEpoch(user.id);
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    epoch,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secretKey());
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || typeof payload.email !== "string") return null;
    const tokenEpoch =
      typeof payload.epoch === "number" ? payload.epoch : Number(payload.epoch);
    const epoch = await currentSessionEpoch(payload.sub);
    if (Number.isFinite(tokenEpoch) && tokenEpoch !== epoch) return null;

    const live = await sql<{
      id: string;
      email: string;
      name: string;
      role: Role;
      active: boolean;
      locked_at: string | null;
    }>(
      `select id, email, name, role, active, locked_at
       from users where id = $1 limit 1`,
      [payload.sub],
    );
    const row = live[0];
    if (!row || !row.active) return null;

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role === "admin" ? "admin" : "member",
    };
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new AuthError("Je moet inloggen.", 401);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") {
    throw new AuthError("Alleen admins mogen dit.", 403);
  }
  return user;
}

/**
 * Admin session, or one-shot migration via SETUP_BOOTSTRAP_SECRET.
 * Accepts (in order): JSON body.bootstrapSecret, x-chilimate-setup,
 * Authorization Bearer, or ?setup= query (some hosts strip custom headers).
 */
export async function requireAdminOrBootstrapSecret(
  request: Request,
  bodySecret?: string,
): Promise<SessionUser | { kind: "bootstrap" }> {
  const expected = resolveSetupBootstrapSecret();
  const auth = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(auth);
  let querySecret = "";
  try {
    querySecret = new URL(request.url).searchParams.get("setup") ?? "";
  } catch {
    // ignore
  }
  const provided = normalizeSecret(
    bodySecret ||
      request.headers.get("x-chilimate-setup") ||
      match?.[1] ||
      querySecret ||
      "",
  );
  if (expected && provided && secretsEqual(provided, expected)) {
    return { kind: "bootstrap" };
  }
  return requireAdmin();
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function findUserByEmail(email: string) {
  const rows = await sql<{
    id: string;
    email: string;
    name: string;
    role: Role;
    password_hash: string;
    active: boolean;
    failed_login_count: number;
    locked_at: string | null;
  }>(
    `select id, email, name, role, password_hash, active,
            failed_login_count, locked_at
     from users where lower(email) = lower($1) limit 1`,
    [email.trim()],
  );
  return rows[0] ?? null;
}

export async function countUsers() {
  const rows = await sql<{ count: string }>(
    "select count(*)::text as count from users",
  );
  return Number(rows[0]?.count ?? 0);
}
