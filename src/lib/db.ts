import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;

type LocalDb = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
  exec: (sql: string) => Promise<unknown>;
};

const globalForDb = globalThis as unknown as {
  __chilimatePglite?: Promise<LocalDb>;
};

function plainRows<T>(rows: unknown[]): T[] {
  return JSON.parse(JSON.stringify(rows)) as T[];
}

function poolConfig(): pg.PoolConfig {
  const sslDisabled = /sslmode=disable/i.test(databaseUrl);
  const wantsSsl =
    !sslDisabled &&
    (/sslmode=require/i.test(databaseUrl) ||
      /neon\.tech|supabase\.co|amazonaws\.com|railway\.app|render\.com/i.test(
        databaseUrl,
      ));
  return {
    connectionString: databaseUrl,
    max: 5,
    connectionTimeoutMillis: 20_000,
    idleTimeoutMillis: 30_000,
    ...(wantsSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

async function getPool() {
  if (!pool) {
    pool = new pg.Pool(poolConfig());
    pool.on("error", (err) => {
      console.error("pg pool error", err.message);
    });
  }
  return pool;
}

function isTransientDbError(error: unknown) {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code?: string }).code ?? "")
      : "";
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error);
  return (
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "57P01" || // admin_shutdown
    code === "57P03" || // cannot_connect_now
    code === "53300" || // too_many_connections
    message.includes("timeout") ||
    message.includes("terminat") ||
    message.includes("connection") ||
    message.includes("the database system is starting")
  );
}

async function queryPostgres<T>(
  text: string,
  params: unknown[],
): Promise<T[]> {
  const client = await getPool();
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return (await client.query(text, params)).rows as T[];
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === 2) break;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    return queryPostgres<T>(text, params);
  }
  globalForDb.__chilimatePglite ??= startLocal().catch((error: unknown) => {
    globalForDb.__chilimatePglite = undefined;
    throw error;
  });
  const db = await globalForDb.__chilimatePglite;
  const result = await db.query(text, params);
  return plainRows<T>(result.rows as unknown[]);
}

/** Serialize critical work across instances when Postgres is available. */
export async function withAdvisoryLock<T>(
  key: number,
  fn: () => Promise<T>,
): Promise<T> {
  if (databaseUrl === "") {
    return fn();
  }
  const pool = await getPool();
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock($1)", [key]);
    return await fn();
  } finally {
    try {
      await client.query("select pg_advisory_unlock($1)", [key]);
    } catch {
      // ignore unlock errors
    }
    client.release();
  }
}

async function startLocal(): Promise<LocalDb> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  return db;
}
