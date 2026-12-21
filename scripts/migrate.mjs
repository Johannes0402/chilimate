import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

function pgClientConfig(rawUrl) {
  const isSupabase = /supabase\.(co|com)|pooler\.supabase/i.test(rawUrl);
  if (!isSupabase) {
    return { connectionString: rawUrl, connectionTimeoutMillis: 20_000 };
  }
  // Node/pg maps sslmode=require to verify-full; strip it and set SSL explicitly.
  const parsed = new URL(rawUrl);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("uselibpqcompat");
  return {
    connectionString: parsed.toString(),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 20_000,
  };
}

const connectionString = process.env.DATABASE_URL_UNPOOLED?.trim() || url;
let lastError;
for (let attempt = 1; attempt <= 5; attempt++) {
  const client = new pg.Client(pgClientConfig(connectionString));
  try {
    await client.connect();
    await client.query("begin");
    try {
      // Transaction lock: a pooled connection must not keep this lock after migrate.
      await client.query("set local lock_timeout = '15s'");
      await client.query("set local statement_timeout = '20s'");
      await client.query("select pg_advisory_xact_lock(7272741)");
      await client.query(
        "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
      );
      const done = new Set(
        (await client.query("select name from schema_migrations")).rows.map(
          (r) => r.name,
        ),
      );
      for (const file of files.filter((f) => !done.has(f))) {
        await client.query("savepoint migrate_file");
        try {
          await client.query(await readFile(`migrations/${file}`, "utf8"));
          await client.query(
            "insert into schema_migrations (name) values ($1)",
            [file],
          );
          await client.query("release savepoint migrate_file");
          console.log(`migrate: applied ${file}`);
        } catch (error) {
          await client.query("rollback to savepoint migrate_file");
          throw error;
        }
      }
      await client.query("commit");
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        // ignore
      }
      throw error;
    } finally {
      await client.end();
    }
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    try {
      await client.end();
    } catch {
      // ignore
    }
    console.warn(`migrate: attempt ${attempt}/5 failed:`, error?.message || error);
    if (attempt < 5) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}
if (lastError) {
  // Schema is also applied at runtime via ensureMigrations(); don't brick deploys.
  console.warn(
    "migrate: giving up after retries; runtime ensureMigrations will retry.",
    lastError?.message || lastError,
  );
  process.exit(0);
}
