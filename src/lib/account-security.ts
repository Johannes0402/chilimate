import { createHash } from "node:crypto";
import { sql } from "./db";
import { newId } from "./ids";

export const MAX_FAILED_LOGINS = 5;
/** Per-IP ceiling so one attacker cannot lock every account. */
const MAX_IP_FAILURES_PER_WINDOW = 20;
const IP_WINDOW_MS = 60 * 60 * 1000;

export function hashClientIp(ip: string) {
  return createHash("sha256").update(ip.trim().toLowerCase()).digest("hex");
}

export function clientIpFromRequest(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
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

export async function ipThrottleBlocked(ipHash: string) {
  const scope = `ip:${ipHash}`;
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
  if (Date.now() - started > IP_WINDOW_MS) return false;
  return Boolean(row.locked_at) || Number(row.fail_count) >= MAX_IP_FAILURES_PER_WINDOW;
}

export async function recordIpFailure(ipHash: string) {
  return bumpThrottle(`ip:${ipHash}`, MAX_IP_FAILURES_PER_WINDOW, IP_WINDOW_MS);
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
