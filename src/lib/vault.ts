import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import {
  deriveAuthKey,
  hashPassword,
  resolveAuthSecret,
  verifyPassword,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseReceiptFile } from "@/lib/receipts";
import { ensureSeeded } from "@/lib/seed";
import { hashRateLimitPart } from "@/lib/persistent-rate-limit";
import type { VaultDocument } from "@/lib/vault-types";

export type { VaultDocument, VaultKind } from "@/lib/vault-types";
export { isVaultKind } from "@/lib/vault-types";

export const VAULT_COOKIE = "chilimate_vault";
export const VAULT_UNLOCK_SECONDS = 30 * 60;
const HASH_KEY = "vault_password_hash";
const EPOCH_KEY = "vault_epoch";

function vaultKey() {
  const secret = resolveAuthSecret();
  if (!secret) throw new Error("AUTH_SECRET ontbreekt.");
  return deriveAuthKey(`vault:${secret}`);
}

export async function vaultPasswordConfigured() {
  await ensureSeeded();
  const rows = await sql<{ value: string }>(
    `select value from settings where key = $1::text limit 1`,
    [HASH_KEY],
  );
  return Boolean(rows[0]?.value);
}

async function vaultEpoch() {
  const rows = await sql<{ value: string }>(
    `select value from settings where key = $1::text limit 1`,
    [EPOCH_KEY],
  );
  return Number(rows[0]?.value ?? "0") || 0;
}

export async function setVaultPassword(password: string) {
  const hash = await hashPassword(password);
  const nextEpoch = (await vaultEpoch()) + 1;
  await sql(
    `insert into settings (key, value) values ($1::text, $2::text)
     on conflict (key) do update set value = excluded.value`,
    [HASH_KEY, hash],
  );
  await sql(
    `insert into settings (key, value) values ($1::text, $2::text)
     on conflict (key) do update set value = excluded.value`,
    [EPOCH_KEY, String(nextEpoch)],
  );
}

export async function vaultPasswordMatches(password: string) {
  const rows = await sql<{ value: string }>(
    `select value from settings where key = $1::text limit 1`,
    [HASH_KEY],
  );
  const hash = rows[0]?.value;
  if (!hash) return false;
  return verifyPassword(password, hash);
}

const VAULT_FAIL_MAX = 8;
const VAULT_FAIL_WINDOW_MS = 15 * 60 * 1000;

function vaultFailScope(userId: string) {
  return `vault:${hashRateLimitPart(userId)}`;
}

export async function vaultAttemptsBlocked(userId: string) {
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
    locked_at: string | null;
  }>(
    `select fail_count, window_started_at, locked_at
     from login_throttle where scope = $1::text`,
    [vaultFailScope(userId)],
  );
  const row = rows[0];
  if (!row) return false;
  const started = new Date(row.window_started_at).getTime();
  if (Date.now() - started > VAULT_FAIL_WINDOW_MS) return false;
  return Boolean(row.locked_at) || Number(row.fail_count) >= VAULT_FAIL_MAX;
}

export async function recordVaultFailure(userId: string) {
  const scope = vaultFailScope(userId);
  const rows = await sql<{
    fail_count: number;
    window_started_at: string;
  }>(
    `select fail_count, window_started_at from login_throttle where scope = $1::text`,
    [scope],
  );
  const current = rows[0];
  if (!current) {
    await sql(
      `insert into login_throttle (scope, fail_count, window_started_at, locked_at, updated_at)
       values ($1::text, 1, now(), null, now())
       on conflict (scope) do update set
         fail_count = 1,
         window_started_at = now(),
         locked_at = null,
         updated_at = now()`,
      [scope],
    );
    return;
  }
  const started = new Date(current.window_started_at).getTime();
  if (Date.now() - started > VAULT_FAIL_WINDOW_MS) {
    await sql(
      `update login_throttle
       set fail_count = 1, window_started_at = now(), locked_at = null, updated_at = now()
       where scope = $1::text`,
      [scope],
    );
    return;
  }
  const next = Number(current.fail_count) + 1;
  await sql(
    `update login_throttle
     set fail_count = $2::int,
         locked_at = case when $3::int >= $4::int then coalesce(locked_at, now()) else locked_at end,
         updated_at = now()
     where scope = $1::text`,
    [scope, next, next, VAULT_FAIL_MAX],
  );
}

export async function clearVaultFailures(userId: string) {
  await sql(`delete from login_throttle where scope = $1::text`, [
    vaultFailScope(userId),
  ]);
}

export async function createVaultUnlockToken(userId: string) {
  const epoch = await vaultEpoch();
  return new SignJWT({ vault: true, epoch })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${VAULT_UNLOCK_SECONDS}s`)
    .sign(vaultKey());
}

export function vaultCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export async function setVaultUnlockCookie(userId: string) {
  const token = await createVaultUnlockToken(userId);
  const jar = await cookies();
  jar.set(VAULT_COOKIE, token, vaultCookieOptions(VAULT_UNLOCK_SECONDS));
}

export async function clearVaultUnlockCookie() {
  const jar = await cookies();
  jar.set(VAULT_COOKIE, "", vaultCookieOptions(0));
}

export async function isVaultUnlocked(userId: string) {
  if (!(await vaultPasswordConfigured())) return false;
  const jar = await cookies();
  const token = jar.get(VAULT_COOKIE)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, vaultKey());
    if (payload.sub !== userId || payload.vault !== true) return false;
    const epoch = await vaultEpoch();
    const tokenEpoch =
      typeof payload.epoch === "number" ? payload.epoch : Number(payload.epoch);
    return Number.isFinite(tokenEpoch) && tokenEpoch === epoch;
  } catch {
    return false;
  }
}

export async function listVaultDocuments() {
  await ensureSeeded();
  return sql<VaultDocument>(
    `select d.id, d.title, d.kind, d.filename, d.mime_type, d.size_bytes,
            u.name as uploaded_by_name, d.created_at
     from vault_documents d
     left join users u on u.id = d.uploaded_by
     order by d.created_at desc`,
  );
}

export async function parseVaultFile(file: File) {
  const parsed = await parseReceiptFile(file);
  if ("error" in parsed) {
    const message =
      parsed.error === "Bijlage mag maximaal 4 MB zijn."
        ? "Een PDF mag maximaal 4 MB zijn. Een foto moet na verkleinen binnen 4 MB vallen."
        : parsed.error === "Factuur of bon (PDF/foto) is verplicht."
          ? "Kies een PDF of foto."
          : parsed.error ===
              "Bestandstype niet herkend. Gebruik PDF, JPG, PNG of WEBP."
            ? "Bestandstype niet herkend. Gebruik PDF, JPG, PNG, WEBP of HEIC."
            : parsed.error === "Alleen PDF of foto (JPG, PNG, WEBP) is toegestaan."
              ? "Alleen PDF of foto (JPG, PNG, WEBP, HEIC) is toegestaan."
              : parsed.error;
    return { error: message };
  }
  return parsed;
}
