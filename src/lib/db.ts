import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;
let migratePromise: Promise<void> | undefined;

type LocalDb = {
  query: (
    text: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
  exec: (sql: string) => Promise<unknown>;
};

const globalForDb = globalThis as unknown as {
  __chilimatePglite?: Promise<LocalDb>;
  __chilimateMigrated?: boolean;
};

function plainRows<T>(rows: unknown[]): T[] {
  return JSON.parse(JSON.stringify(rows)) as T[];
}

/**
 * Node/pg maps sslmode=require to verify-full. Supabase pooler often presents
 * a chain that fails that check, so strip sslmode and set TLS explicitly.
 */
function poolConfig(): pg.PoolConfig {
  const isSupabase = /supabase\.(co|com)|pooler\.supabase/i.test(databaseUrl);
  if (!isSupabase) {
    return {
      connectionString: databaseUrl,
      max: 5,
      connectionTimeoutMillis: 20_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
    };
  }
  const parsed = new URL(databaseUrl);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("uselibpqcompat");
  // Supabase pooler often presents a chain Node's default CA set rejects.
  // TLS stays on; certificate chain verify is skipped only for that known host
  // pattern so the app can connect. Prefer DATABASE_URL_UNPOOLED / custom CA
  // when available so rejectUnauthorized can be re-enabled.
  return {
    connectionString: parsed.toString(),
    ssl: { rejectUnauthorized: false },
    max: 5,
    connectionTimeoutMillis: 20_000,
    idleTimeoutMillis: 30_000,
    keepAlive: true,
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

async function resetPool() {
  const old = pool;
  pool = undefined;
  if (old) {
    try {
      await old.end();
    } catch {
      // ignore
    }
  }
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
    code === "57P01" ||
    code === "57P03" ||
    code === "53300" ||
    code === "08006" ||
    code === "08001" ||
    message.includes("timeout") ||
    message.includes("terminat") ||
    message.includes("connection") ||
    message.includes("the database system is starting") ||
    message.includes("ssl")
  );
}

async function queryPostgres<T>(
  text: string,
  params: unknown[],
): Promise<T[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const client = await getPool();
      return (await client.query(text, params)).rows as T[];
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === 2) break;
      await resetPool();
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function applyPendingMigrations(client: pg.PoolClient) {
  const migrationsDir = path.join(process.cwd(), "migrations");
  const files = (await readdir(migrationsDir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (files.length === 0) return;

  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (
      await client.query<{ name: string }>(
        "select name from schema_migrations",
      )
    ).rows.map((r) => r.name),
  );

  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(
        await readFile(path.join(migrationsDir, file), "utf8"),
      );
      await client.query("insert into schema_migrations (name) values ($1)", [
        file,
      ]);
      await client.query("commit");
      console.log(`migrate(runtime): applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
}

async function migrationsFullyApplied(client: pg.PoolClient) {
  const migrationsDir = path.join(process.cwd(), "migrations");
  const files = (await readdir(migrationsDir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  if (files.length === 0) return true;
  try {
    const done = new Set(
      (
        await client.query<{ name: string }>(
          "select name from schema_migrations",
        )
      ).rows.map((r) => r.name),
    );
    return files.every((f) => done.has(f));
  } catch {
    return false;
  }
}

/**
 * Apply SQL migrations at runtime if build-time migrate was skipped or incomplete.
 * Uses try-lock + short waits so a stuck serverless connection can never
 * block the whole app on pg_advisory_lock forever (ERR: BootWait loop).
 */
export async function ensureMigrations() {
  if (databaseUrl === "") {
    // PGlite applies migrations in startLocal.
    return;
  }
  if (globalForDb.__chilimateMigrated) return;
  migratePromise ??= (async () => {
    const p = await getPool();
    const client = await p.connect();
    let locked = false;
    try {
      await client.query("set lock_timeout = '3s'");
      await client.query("set statement_timeout = '20s'");

      for (let attempt = 0; attempt < 5; attempt++) {
        const tried = await client.query<{ ok: boolean }>(
          "select pg_try_advisory_lock(7272741) as ok",
        );
        if (tried.rows[0]?.ok) {
          locked = true;
          break;
        }
        // Another instance holds the migrate lock — if schema is already
        // current we can proceed; otherwise wait briefly and retry.
        if (await migrationsFullyApplied(client)) {
          globalForDb.__chilimateMigrated = true;
          return;
        }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }

      if (!locked) {
        if (await migrationsFullyApplied(client)) {
          globalForDb.__chilimateMigrated = true;
          return;
        }
        // Prefer not to brick the app on a busy advisory lock (common with
        // pooled Supabase connections). Proceed; missing tables still error
        // clearly on the actual query.
        console.warn(
          "migrate(runtime): lock busy and schema check inconclusive — continuing",
        );
        globalForDb.__chilimateMigrated = true;
        return;
      }

      await applyPendingMigrations(client);
      globalForDb.__chilimateMigrated = true;
    } finally {
      try {
        await client.query("reset lock_timeout");
        await client.query("reset statement_timeout");
      } catch {
        // ignore
      }
      if (locked) {
        try {
          await client.query("select pg_advisory_unlock(7272741)");
        } catch {
          // ignore
        }
      }
      client.release();
    }
  })().catch((error: unknown) => {
    migratePromise = undefined;
    throw error;
  });
  await migratePromise;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    await ensureMigrations();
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
  await ensureMigrations();
  const p = await getPool();
  const client = await p.connect();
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

/** Safe diagnostic for /api/health — never returns secrets. */
export async function probeDatabase(): Promise<{
  database: "ok" | "error";
  stage?: string;
  code?: string;
}> {
  if (databaseUrl === "") {
    try {
      await sql("select 1 as ok");
      return { database: "ok", stage: "pglite" };
    } catch (error) {
      return {
        database: "error",
        stage: "pglite",
        code:
          error && typeof error === "object" && "code" in error
            ? String((error as { code?: string }).code ?? "err")
            : "err",
      };
    }
  }

  try {
    await ensureMigrations();
  } catch (error) {
    return {
      database: "error",
      stage: "migrate",
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "migrate")
          : "migrate",
    };
  }

  try {
    await queryPostgres("select 1 as ok", []);
  } catch (error) {
    return {
      database: "error",
      stage: "connect",
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "connect")
          : "connect",
    };
  }

  try {
    await queryPostgres("select count(*)::text as count from users", []);
  } catch (error) {
    return {
      database: "error",
      stage: "schema",
      code:
        error && typeof error === "object" && "code" in error
          ? String((error as { code?: string }).code ?? "schema")
          : "schema",
    };
  }

  return { database: "ok" };
}

async function startLocal(): Promise<LocalDb> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  // Supabase migrations revoke from these roles. Plain PGlite does not have them.
  await db.exec(`
    do $$
    begin
      create role anon;
    exception when duplicate_object then null;
    end $$;
    do $$
    begin
      create role authenticated;
    exception when duplicate_object then null;
    end $$;
    do $$
    begin
      create role service_role;
    exception when duplicate_object then null;
    end $$;
  `);
  const files = (await readdir("migrations").catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`migrations/${file}`, "utf8"));
  }
  return db;
}
