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
      ssl:
        databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
          ? undefined
          : { rejectUnauthorized: false },
    });
    try {
      await pool.query('create extension if not exists "pgcrypto"');
    } catch {
      // Extension may already exist or be managed by the host.
    }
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
