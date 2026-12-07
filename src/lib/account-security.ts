import { createHash } from "node:crypto";
import { sql } from "./db";
import { newId } from "./ids";

/**
 * Throttle scopes:
 * - IP+email: prevents one attacker from locking a member for everyone
 * - IP alone: limits credential stuffing / DB write amplification
 */
const MAX_EMAIL_IP_FAILURES = 10;
const EMAIL_IP_WINDOW_MS = 15 * 60 * 1000;
const MAX_IP_FAILURES = 40;
const IP_WINDOW_MS = 15 * 60 * 1000;

function hashPart(value: string) {
  return createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

function emailIpScope(email: string, ip: string) {
  return `login:emailip:${hashPart(email)}:${hashPart(ip)}`;
}

function ipScope(ip: string) {
  return `login:ip:${hashPart(ip)}`;
}

async function bumpThrottle(scope: string, max: number, windowMs: number) {
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
    locked_at: string | null;
  }>("select fail_count, window_started_at, locked_at from login_throttle where scope = $1", [
    scope,
  ]);
  const now = Date.now();
  const current = rows[0];
  if (!current) {
    await sql(
      `insert into login_throttle (scope, fail_count, window_started_at, locked_at, updated_at)
       values ($1, 1, now(), null, now())
       on conflict (scope) do update set
         fail_count = 1,
         window_started_at = now(),
         locked_at = null,
         updated_at = now()`,
      [scope],
    );
    return { fail_count: 1, locked: false };
  }

  const started = new Date(current.window_started_at).getTime();
  if (now - started > windowMs) {
    await sql(
      `update login_throttle
       set fail_count = 1, window_started_at = now(), locked_at = null, updated_at = now()
       where scope = $1`,
      [scope],
    );
    return { fail_count: 1, locked: false };
  }

  const next = Number(current.fail_count) + 1;
  const locked = next >= max;
  await sql(
    `update login_throttle
     set fail_count = $2,
         locked_at = case when $3 then coalesce(locked_at, now()) else locked_at end,
         updated_at = now()
     where scope = $1`,
    [scope, next, locked],
  );
  return { fail_count: next, locked };
}

async function scopeBlocked(scope: string, max: number, windowMs: number) {
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
    locked_at: string | null;
  }>("select fail_count, window_started_at, locked_at from login_throttle where scope = $1", [
    scope,
  ]);
  const row = rows[0];
  if (!row) return false;
  const started = new Date(row.window_started_at).getTime();
  if (Date.now() - started > windowMs) return false;
  return Boolean(row.locked_at) || Number(row.fail_count) >= max;
}

export async function loginThrottleBlocked(email: string, ip: string) {
  if (await scopeBlocked(ipScope(ip), MAX_IP_FAILURES, IP_WINDOW_MS)) return true;
  return scopeBlocked(
    emailIpScope(email, ip),
    MAX_EMAIL_IP_FAILURES,
    EMAIL_IP_WINDOW_MS,
  );
}

export async function recordLoginFailure(email: string, ip: string) {
  await bumpThrottle(ipScope(ip), MAX_IP_FAILURES, IP_WINDOW_MS);
  return bumpThrottle(
    emailIpScope(email, ip),
    MAX_EMAIL_IP_FAILURES,
    EMAIL_IP_WINDOW_MS,
  );
}

export async function clearLoginThrottle(email: string, ip: string) {
  await sql(`delete from login_throttle where scope = $1`, [
    emailIpScope(email, ip),
  ]);
}

/** @deprecated kept for unlockUser paths that clear any leftover email-only scopes */
export async function clearEmailLoginThrottle(email: string) {
  const prefix = `login:email:${hashPart(email)}`;
  const emailIpPrefix = `login:emailip:${hashPart(email)}:`;
  await sql(
    `delete from login_throttle
     where scope = $1 or scope like $2`,
    [prefix, `${emailIpPrefix}%`],
  );
}

/** Clears legacy user lock columns. */
export async function clearFailedLogins(userId: string) {
  await sql(
    `update users
     set failed_login_count = 0, locked_at = null
     where id = $1`,
    [userId],
  );
}

export async function unlockUser(userId: string) {
  const rows = await sql<{ email: string }>(
    `select email from users where id = $1 limit 1`,
    [userId],
  );
  await clearFailedLogins(userId);
  if (rows[0]?.email) {
    await clearEmailLoginThrottle(rows[0].email);
  }
}

export async function cancelPendingPasswordResets(userId: string) {
  await sql(
    `update password_reset_requests
     set status = 'rejected',
         note = 'Geannuleerd: account uitgeschakeld',
         reviewed_at = now()
     where user_id = $1 and status = 'pending'`,
    [userId],
  );
}

export async function requestPasswordReset(email: string) {
  const users = await sql<{ id: string; email: string; active: boolean }>(
    `select id, email, active from users where lower(email) = lower($1) limit 1`,
    [email],
  );
  const user = users[0];
  if (!user || !user.active) {
    return { created: false as const };
  }

  const pending = await sql<{ id: string }>(
    `select id from password_reset_requests
     where user_id = $1 and status = 'pending'
     limit 1`,
    [user.id],
  );
  if (pending[0]) {
    return { created: false as const, alreadyPending: true as const };
  }

  await sql(
    `insert into password_reset_requests (id, user_id, email, status)
     values ($1, $2, $3, 'pending')`,
    [newId(), user.id, user.email],
  );
  return { created: true as const };
}

/** Per signed-in user create quota for kasboek bookings. */
export async function transactionCreateAllowed(userId: string) {
  const scope = `tx:create:${userId}`;
  const max = 30;
  const windowMs = 60 * 60 * 1000;
  if (await scopeBlocked(scope, max, windowMs)) {
    return false;
  }
  await bumpThrottle(scope, max, windowMs);
  return true;
}
