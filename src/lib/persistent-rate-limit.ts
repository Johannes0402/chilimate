import { createHash } from "node:crypto";
import { sql } from "@/lib/db";

/**
 * DB-backed rate limit using login_throttle rows.
 * Counts every call in the window (success or failure).
 */
export async function consumePersistentRateLimit(
  scope: string,
  max: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const safeScope = scope.slice(0, 200);
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
  }>(
    "select fail_count, window_started_at from login_throttle where scope = $1",
    [safeScope],
  );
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
      [safeScope],
    );
    return { ok: true };
  }

  const started = new Date(current.window_started_at).getTime();
  if (now - started > windowMs) {
    await sql(
      `update login_throttle
       set fail_count = 1, window_started_at = now(), locked_at = null, updated_at = now()
       where scope = $1`,
      [safeScope],
    );
    return { ok: true };
  }

  const count = Number(current.fail_count) || 0;
  if (count >= max) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((started + windowMs - now) / 1000)),
    };
  }

  await sql(
    `update login_throttle
     set fail_count = $2,
         locked_at = case when $2 >= $3 then coalesce(locked_at, now()) else locked_at end,
         updated_at = now()
     where scope = $1`,
    [safeScope, count + 1, max],
  );
  return { ok: true };
}

export function hashRateLimitPart(value: string) {
  return createHash("sha256")
    .update(value.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);
}
