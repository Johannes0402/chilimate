import { timingSafeEqual } from "node:crypto";
import { AuthError, normalizeSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import { clientIp } from "@/lib/request-meta";

const LOCK_KEY = "data_migrate_locked";

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Dedicated cutover secret only — never SETUP_BOOTSTRAP_SECRET. */
export function resolveDataMigrateSecrets(): string[] {
  const raw = normalizeSecret(process.env.DATA_MIGRATE_SECRET ?? "");
  return raw.length >= 16 ? [raw] : [];
}

export async function isDataMigrateLocked(): Promise<boolean> {
  const rows = await sql<{ value: string }>(
    "select value from settings where key = $1 limit 1",
    [LOCK_KEY],
  );
  return rows[0]?.value === "1";
}

export async function lockDataMigrate(): Promise<void> {
  await sql(
    `insert into settings (key, value) values ($1, '1')
     on conflict (key) do update set value = '1'`,
    [LOCK_KEY],
  );
}

function providedMigrateSecret(request: Request, bodySecret?: string) {
  const auth = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1] ?? "";
  return normalizeSecret(
    bodySecret ||
      request.headers.get("x-chilimate-migrate") ||
      bearer ||
      "",
  );
}

export function headerHasMigrateSecret(request: Request): boolean {
  return providedMigrateSecret(request).length > 0;
}

/**
 * One-shot cutover auth: DATA_MIGRATE_SECRET only, refuses after migrate lock.
 * No SETUP_BOOTSTRAP_SECRET and no query-string secrets.
 * Remove DATA_MIGRATE_SECRET after cutover.
 */
export async function requireDataMigrateSecret(
  request: Request,
  bodySecret?: string,
): Promise<void> {
  const ip = clientIp(request);
  const limited = await consumePersistentRateLimit(
    `data-migrate:${hashRateLimitPart(ip)}`,
    5,
    15 * 60 * 1000,
  );
  if (!limited.ok) {
    throw new AuthError(
      `Te veel migratiepogingen. Probeer over ${limited.retryAfterSec}s.`,
      429,
    );
  }

  if (await isDataMigrateLocked()) {
    throw new AuthError(
      "Data-migratie is afgerond en vergrendeld. Dit eindpunt is uitgeschakeld.",
      410,
    );
  }

  const expected = resolveDataMigrateSecrets();
  if (expected.length === 0) {
    throw new AuthError("Migratie-secret ontbreekt op de server.", 503);
  }

  const provided = providedMigrateSecret(request, bodySecret);
  if (!provided || !expected.some((secret) => secretsEqual(provided, secret))) {
    throw new AuthError("Ongeldige migratie-code.", 401);
  }
}
