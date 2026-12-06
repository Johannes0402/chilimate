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

async function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 5,
    });
  }
  return pool;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    const client = await getPool();
    return (await client.query(text, params)).rows as T[];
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
