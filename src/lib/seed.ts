import { sql, withAdvisoryLock } from "./db";

/**
 * Authenticated bootstrap only. Never deletes ledger data.
 * Defaults also live in migrations/005_default_settings.sql.
 */
const globalForSeed = globalThis as unknown as {
  __chilimateSeeding?: Promise<void>;
};

export async function ensureSeeded() {
  if (!globalForSeed.__chilimateSeeding) {
    globalForSeed.__chilimateSeeding = runSeed().catch((error: unknown) => {
      globalForSeed.__chilimateSeeding = undefined;
      throw error;
    });
  }
  await globalForSeed.__chilimateSeeding;
}

async function runSeed() {
  await withAdvisoryLock(7272742, async () => {
    const defaults: Array<[string, string]> = [
      ["annual_community_due_usd", "2500"],
      ["community_dues_start_year", "2027"],
      ["community_name", "Chilimate / New Earth"],
      ["fx_eur_usd", "1.10"],
      ["import_source", "Geen demodata in broncode; vul via Beheer"],
      ["data_import_version", "empty_v1"],
    ];
    for (const [key, value] of defaults) {
      await sql(
        `insert into settings (key, value) values ($1, $2)
         on conflict (key) do nothing`,
        [key, value],
      );
    }
  });
}
