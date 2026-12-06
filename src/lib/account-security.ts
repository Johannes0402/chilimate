import { sql } from "./db";
import { newId } from "./ids";

export const MAX_FAILED_LOGINS = 5;
/** Temporary lock; auto-clears so attackers cannot permanently lock members. */
export const ACCOUNT_LOCKOUT_MS = 30 * 60 * 1000;
/** Global ceiling (no client IP) so one attacker cannot spray every account. */
const MAX_GLOBAL_FAILURES_PER_WINDOW = 40;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;
const GLOBAL_SCOPE = "login:global";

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

export async function globalLoginThrottleBlocked() {
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
    locked_at: string | null;
  }>("select fail_count, window_started_at, locked_at from login_throttle where scope = $1", [
    GLOBAL_SCOPE,
  ]);
  const row = rows[0];
  if (!row) return false;
  const started = new Date(row.window_started_at).getTime();
  if (Date.now() - started > GLOBAL_WINDOW_MS) return false;
  return (
    Boolean(row.locked_at) ||
    Number(row.fail_count) >= MAX_GLOBAL_FAILURES_PER_WINDOW
  );
}

export async function recordGlobalLoginFailure() {
  return bumpThrottle(
    GLOBAL_SCOPE,
    MAX_GLOBAL_FAILURES_PER_WINDOW,
    GLOBAL_WINDOW_MS,
  );
}

export function accountLockActive(lockedAt: string | null, failedCount: number) {
  if (failedCount < MAX_FAILED_LOGINS && !lockedAt) return false;
  if (!lockedAt) return failedCount >= MAX_FAILED_LOGINS;
  const age = Date.now() - new Date(lockedAt).getTime();
  if (Number.isNaN(age)) return true;
  return age < ACCOUNT_LOCKOUT_MS;
}

export async function recordFailedLogin(userId: string) {
  const rows = await sql<{
    failed_login_count: number;
    locked_at: string | null;
  }>(
    `update users
     set failed_login_count = failed_login_count + 1,
         locked_at = case
           when failed_login_count + 1 >= $2 then coalesce(locked_at, now())
           else locked_at
         end
     where id = $1
     returning failed_login_count, locked_at`,
    [userId, MAX_FAILED_LOGINS],
  );
  return rows[0] ?? null;
}

export async function clearFailedLogins(userId: string) {
  await sql(
    `update users
     set failed_login_count = 0, locked_at = null
     where id = $1`,
    [userId],
  );
}

/** Drop an expired temporary lock so the member can try again. */
export async function clearExpiredLockIfNeeded(
  userId: string,
  lockedAt: string | null,
  failedCount: number,
) {
  if (!lockedAt && failedCount < MAX_FAILED_LOGINS) return false;
  if (accountLockActive(lockedAt, failedCount)) return false;
  await clearFailedLogins(userId);
  return true;
}

export async function unlockUser(userId: string) {
  await clearFailedLogins(userId);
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
