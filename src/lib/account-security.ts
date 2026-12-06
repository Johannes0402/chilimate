import { createHash } from "node:crypto";
import { sql } from "./db";
import { newId } from "./ids";

/** Per-email cooldown only — no account lock that other people can trigger. */
const MAX_EMAIL_FAILURES_PER_WINDOW = 10;
const EMAIL_WINDOW_MS = 15 * 60 * 1000;

function emailScope(email: string) {
  const hash = createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);
  return `login:email:${hash}`;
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

export async function emailLoginThrottleBlocked(email: string) {
  const scope = emailScope(email);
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
  if (Date.now() - started > EMAIL_WINDOW_MS) return false;
  return (
    Boolean(row.locked_at) ||
    Number(row.fail_count) >= MAX_EMAIL_FAILURES_PER_WINDOW
  );
}

export async function recordEmailLoginFailure(email: string) {
  return bumpThrottle(
    emailScope(email),
    MAX_EMAIL_FAILURES_PER_WINDOW,
    EMAIL_WINDOW_MS,
  );
}

export async function clearEmailLoginThrottle(email: string) {
  await sql(`delete from login_throttle where scope = $1`, [emailScope(email)]);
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
