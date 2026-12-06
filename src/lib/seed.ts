import { sql, withAdvisoryLock } from "./db";

/** Empty bootstrap only — no personal or financial figures in shipped source. */
const IMPORT_VERSION = "empty_v1";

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

async function ensureSettings() {
  const defaults: Array<[string, string]> = [
    ["annual_community_due_usd", "2500"],
    ["community_dues_start_year", "2027"],
    ["community_name", "Chilimate / New Earth"],
    ["fx_eur_usd", "1.10"],
    ["import_source", "Geen demodata in broncode; vul via Beheer"],
  ];
  for (const [key, value] of defaults) {
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do nothing`,
      [key, value],
    );
  }
}

async function getSetting(key: string) {
  const rows = await sql<{ value: string }>(
    "select value from settings where key = $1 limit 1",
    [key],
  );
  return rows[0]?.value ?? null;
}

async function setSetting(key: string, value: string) {
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [key, value],
  );
}

async function runSeed() {
  await ensureSettings();
  await withAdvisoryLock(7272742, async () => {
    const version = await getSetting("data_import_version");
    if (version === IMPORT_VERSION) return;
    // Never wipe existing investor/ledger rows — only mark bootstrap complete.
    await setSetting("data_import_version", IMPORT_VERSION);
    await setSetting(
      "import_notes",
      "Geen seed van personen of bedragen in de app-bron. Voer data in via Beheer.",
    );
  });
}
