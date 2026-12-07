import { timingSafeEqual } from "node:crypto";
import { AuthError, normalizeSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request-meta";

const LOCK_KEY = "data_migrate_locked";

function secretsEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Accept DATA_MIGRATE_SECRET and/or SETUP_BOOTSTRAP_SECRET (cutover fallback
 * when the dedicated migrate secret is not bound yet). Lock + remove secrets
 * after import.
 */
export function resolveDataMigrateSecrets(): string[] {
  const out: string[] = [];
  for (const key of ["DATA_MIGRATE_SECRET", "SETUP_BOOTSTRAP_SECRET"] as const) {
    const raw = normalizeSecret(process.env[key] ?? "");
    if (raw.length >= 16 && !out.includes(raw)) out.push(raw);
  }
  return out;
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
 * One-shot cutover auth: dedicated migrate secret (or setup secret fallback),
 * refuses after migrate lock. No query-string secrets.
 * Remove DATA_MIGRATE_SECRET / disable migrate after cutover.
 */
export async function requireDataMigrateSecret(
  request: Request,
  bodySecret?: string,
): Promise<void> {
  const ip = clientIp(request);
  const limited = consumeRateLimit(`data-migrate:${ip}`, 5, 15 * 60 * 1000);
  if (!limited.ok) {
    throw new AuthError(
      `Te veel migratiepogingen. Probeer over ${limited.retryAfterSec}s.`,
      429,
    );
  }

  if (await isDataMigrateLocked()) {
    throw new AuthError("Data-migratie is al afgerond en vergrendeld.", 403);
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
