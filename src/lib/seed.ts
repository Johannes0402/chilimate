import { sql, withAdvisoryLock } from "./db";
import { newId } from "./ids";

/** Anonymized demo seed only — no personal names or amounts from the sheet. */
const IMPORT_VERSION = "demo_v2";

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
    ["import_source", "Anonieme demodata (geen persoonsgegevens in broncode)"],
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

async function shouldImportSheetData() {
  const version = await getSetting("data_import_version");
  if (version === IMPORT_VERSION) return false;

  const [countRow] = await sql<{ count: string }>(
    "select count(*)::text as count from investors",
  );
  const count = Number(countRow?.count ?? 0);
  if (version?.startsWith("importing:") && count > 0) return false;
  if (count === 0) return true;

  const [demo] = await sql<{ count: string }>(
    `select count(*)::text as count from investors
     where display_name like 'Unit %' or display_name = 'Open plek'`,
  );
  if (Number(demo?.count ?? 0) > 0) return true;

  // Keep existing non-demo data (e.g. already imported live figures).
  return false;
}

async function clearFinancialData() {
  await sql("delete from community_dues");
  await sql("delete from action_items");
  await sql("delete from meetings");
  await sql("delete from budget_items");
  await sql("delete from contributions");
  await sql("delete from transactions");
  await sql("delete from investors");
}

async function runSeed() {
  await ensureSettings();
  await withAdvisoryLock(7272742, async () => {
    if (!(await shouldImportSheetData())) return;
    await setSetting("data_import_version", `importing:${IMPORT_VERSION}`);
    await clearFinancialData();
    await importDemoData();
    await setSetting("data_import_version", IMPORT_VERSION);
    await setSetting(
      "import_notes",
      "Anonieme demodata voor lege databases. Vervang via Beheer met echte cijfers.",
    );
  });
}

type InvestorSeed = {
  name: string;
  target: number;
  first: number;
  extra: number;
  notes: string;
  order: number;
};

type TxSeed = {
  amount: number;
  category: string;
  description: string;
  direction: "in" | "uit";
};

async function importDemoData() {
  const investors: InvestorSeed[] = [
    { name: "Unit 1", target: 11000, first: 2500, extra: 8500, notes: "", order: 1 },
    { name: "Unit 2", target: 11000, first: 5500, extra: 5500, notes: "", order: 2 },
    { name: "Unit 3", target: 11000, first: 3300, extra: 7700, notes: "", order: 3 },
    { name: "Unit 4", target: 11000, first: 5000, extra: 4000, notes: "", order: 4 },
    { name: "Unit 5", target: 11000, first: 5500, extra: 5000, notes: "", order: 5 },
    { name: "Unit 6", target: 11000, first: 5500, extra: 5500, notes: "", order: 6 },
    { name: "Unit 7", target: 11000, first: 5500, extra: 5500, notes: "", order: 7 },
    {
      name: "Open plek",
      target: 14300,
      first: 0,
      extra: 0,
      notes: "Reservering voor een nieuwe unit.",
      order: 8,
    },
  ];

  for (const inv of investors) {
    const id = newId();
    await sql(
      `insert into investors (id, display_name, target_usd, notes, sort_order)
       values ($1, $2, $3, $4, $5)`,
      [id, inv.name, inv.target, inv.notes, inv.order],
    );
    if (inv.first > 0) {
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1, $2, $3, 'USD', $3, '2024-01-15', $4)`,
        [newId(), id, inv.first, "1e inleg (demo)"],
      );
    }
    if (inv.extra > 0) {
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1, $2, $3, 'USD', $3, '2024-06-01', $4)`,
        [newId(), id, inv.extra, "Extra inleg (demo)"],
      );
    }
  }

  const txs: TxSeed[] = [
    {
      amount: 80000,
      category: "Inleg",
      description: "Totaal inleg naar communitykas (demo)",
      direction: "in",
    },
    {
      amount: 65000,
      category: "Land / bouw / water",
      description: "Demo-subtotaal land en bouw",
      direction: "uit",
    },
    {
      amount: 1200,
      category: "Terrein",
      description: "Demo-subtotaal terreinonderhoud",
      direction: "uit",
    },
    {
      amount: 800,
      category: "Admin / juridisch",
      description: "Demo-subtotaal administratie",
      direction: "uit",
    },
    {
      amount: 5000,
      category: "Onkosten",
      description: "Demo-subtotaal lopende kosten",
      direction: "uit",
    },
    {
      amount: 6200,
      category: "Arbeid",
      description: "Demo-subtotaal arbeid",
      direction: "uit",
    },
  ];

  for (const tx of txs) {
    await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date)
       values ($1, $2, 'USD', 1.10, $2, $3, $4, 'kas', $5, 'approved', 'Demo', '2025-01-01')`,
      [newId(), tx.amount, tx.category, tx.description, tx.direction],
    );
  }

  const budget: Array<[number, string, number, number]> = [
    [2025, "Rancho (demo)", 20000, 1],
    [2025, "Onderhoud / arbeid", 3600, 2],
    [2025, "Water / infrastructuur", 600, 3],
    [2026, "Onderhoud / arbeid", 4800, 1],
    [2026, "Energie / opslag", 10000, 2],
    [2026, "Gemeenschappelijke ruimte", 3000, 3],
    [2027, "Onderhoud / arbeid", 4800, 1],
  ];
  for (const [year, label, planned, order] of budget) {
    await sql(
      `insert into budget_items (id, year, label, planned_usd, sort_order)
       values ($1, $2, $3, $4, $5)`,
      [newId(), year, label, planned, order],
    );
  }

  const legalId = newId();
  await sql(
    `insert into meetings (id, meeting_date, title, attendees, body)
     values ($1, $2, $3, $4, $5)`,
    [
      legalId,
      "2024-08-20",
      "Demo: rechtsvorm en residentie",
      "Deelnemers A, B, C",
      `## Context
Voorbeeldverslag over rechtsvorm en residentie.

## Opties
- Locale vennootschap met board en aandeelhouders.
- Residentie-eisen en belastingindicaties bespreken met de groep.

## Open
Bankrekening en vervolgstappen vastleggen.`,
    ],
  );

  const infraId = newId();
  await sql(
    `insert into meetings (id, meeting_date, title, attendees, body)
     values ($1, $2, $3, $4, $5)`,
    [
      infraId,
      "2024-08-21",
      "Demo: water, stroom en bouw",
      "Deelnemers A, B",
      `## Elektriciteit
Solar + backup besproken als voorbeeld.

## Water
Filters, opslag en seizoenspieken als checklist.

## Bouwen
Duidelijke contracten en gefaseerde betalingen.`,
    ],
  );

  await sql(
    `insert into action_items (id, meeting_id, title, owner, due_date, done) values
      ($1, $5, 'Terreinonderhoud plannen', 'Beheer', null, false),
      ($2, $5, 'Elektriciteitsplan uitwerken', 'Beheer', null, false),
      ($3, $6, 'Rechtsvorm-checklist afronden', 'Admin', null, false),
      ($4, $6, 'Wateropslag inventariseren', 'Beheer', null, false)`,
    [newId(), newId(), newId(), newId(), legalId, infraId],
  );
}
