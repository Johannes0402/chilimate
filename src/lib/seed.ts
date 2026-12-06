import { sql, withAdvisoryLock } from "./db";
import { newId } from "./ids";

/** Bumps when sheet import content changes; triggers replace of demo/old import. */
const IMPORT_VERSION = "sheet_v1";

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
    [
      "import_source",
      "Google Sheet: Chilimate/New earth financiële overview v2",
    ],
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
  // Mid-import marker: only retry when the wipe left an empty set.
  if (version?.startsWith("importing:") && count > 0) return false;
  if (count === 0) return true;

  // Replace anonymized demo units from earlier publishes.
  const [demo] = await sql<{ count: string }>(
    `select count(*)::text as count from investors
     where display_name like 'Unit %' or display_name = 'Open plek'`,
  );
  if (Number(demo?.count ?? 0) > 0) return true;

  // Already has non-demo data under an older/missing version: do not wipe.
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
    // Marker first so concurrent starters skip wipe/import.
    await setSetting("data_import_version", `importing:${IMPORT_VERSION}`);
    await clearFinancialData();
    await importSheetData();
    await setSetting("data_import_version", IMPORT_VERSION);
    await setSetting(
      "import_notes",
      [
        "Geïmporteerd uit sheet Balans/Begroting/verslagen (sheet_v1).",
        "Kasuitgaven als Balans-subtotalen zodat In kas ≈ $1859,50 klopt.",
        "Bonnetjes + Ferry-excels niet regel-voor-regel (voorkomt dubbeltelling).",
        "Open met groep: uitsplitsen land/bouw-post, lening Duco/Pieter, landkoop Tommie/Michel $4000, unit Nieuwe mensen, Edje/Karuna-naam.",
      ].join(" "),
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

async function importSheetData() {
  const investors: InvestorSeed[] = [
    {
      name: "Tom",
      target: 11000,
      first: 2446,
      extra: 8555,
      notes: "",
      order: 1,
    },
    {
      name: "Niels/Eric/Joris",
      target: 11000,
      first: 5500,
      extra: 7600,
      notes: "",
      order: 2,
    },
    {
      name: "Michel",
      target: 11000,
      first: 3300,
      extra: 12743,
      notes:
        "Sheet-noot: Tommie + Michel kochten voor $4000 extra grond — nog te bevestigen of dit in de community komt.",
      order: 3,
    },
    {
      name: "Rianne",
      target: 11000,
      first: 4950,
      extra: 4400,
      notes: "",
      order: 4,
    },
    {
      name: "Ferry/Yashodra",
      target: 11000,
      first: 5500,
      extra: 5126,
      notes: "",
      order: 5,
    },
    {
      name: "Edje/Karuna",
      target: 11000,
      first: 5500,
      extra: 5700,
      notes: "Naam in sheet deels met vraagteken genoteerd — graag bevestigen.",
      order: 6,
    },
    {
      name: "Veer/Margot",
      target: 11000,
      first: 5500,
      extra: 5500,
      notes: "",
      order: 7,
    },
    {
      name: "Nieuwe mensen (open plek)",
      target: 14300,
      first: 6600,
      extra: 0,
      notes:
        "Open unit uit sheet. Gekoppeld aan discussie lening Duco/Pieter — handmatig nalopen met de groep.",
      order: 8,
    },
  ];

  const investorIds: Record<string, string> = {};
  for (const inv of investors) {
    const id = newId();
    investorIds[inv.name] = id;
    await sql(
      `insert into investors (id, display_name, target_usd, notes, sort_order)
       values ($1, $2, $3, $4, $5)`,
      [id, inv.name, inv.target, inv.notes, inv.order],
    );
    if (inv.first > 0) {
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1, $2, $3, 'USD', $3, '2024-01-15', $4)`,
        [newId(), id, inv.first, "1e inleg (sheet)"],
      );
    }
    if (inv.extra > 0) {
      await sql(
        `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
         values ($1, $2, $3, 'USD', $3, '2024-06-01', $4)`,
        [newId(), id, inv.extra, "Extra inleg (sheet)"],
      );
    }
  }

  // Kas volgens sheet: inleg 88920 − uitgaven 87060.50 = 1859.50.
  // Uitgaven als Balans-subtotalen (detailregels + lening Duco/Pieter zijn daarin genett).
  const txs: TxSeed[] = [
    {
      amount: 88920,
      category: "Inleg",
      description: "Totaal inleg naar communitykas (import Balans)",
      direction: "in",
    },
    {
      amount: 71230,
      category: "Land / bouw / water",
      description:
        "Sheet-subtotaal land/lease/rancho/water/gereedschap (incl. netto lening Duco/Pieter $7700 — uitsplitsen met groep)",
      direction: "uit",
    },
    {
      amount: 1125,
      category: "Terrein",
      description: "Boom/Chilimate + tuin/land + bamboe (sheet-subtotaal)",
      direction: "uit",
    },
    {
      amount: 550,
      category: "Admin / juridisch",
      description: "Advocaat SA + donaties + architect Helena (sheet-subtotaal)",
      direction: "uit",
    },
    {
      amount: 5479,
      category: "Onkosten",
      description:
        "Tickets/onkosten Tom, admin, belasting, benzine, leiding, elektra, koers (sheet-subtotaal)",
      direction: "uit",
    },
    {
      amount: 8676.5,
      category: "Arbeid",
      description:
        "Junior, jongens, bewaker, huur gereedschap, diverse (sheet-subtotaal)",
      direction: "uit",
    },
  ];

  for (const tx of txs) {
    await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date)
       values ($1, $2, 'USD', 1.10, $2, $3, $4, 'kas', $5, 'approved', 'Sheet-import', '2025-01-01')`,
      [newId(), tx.amount, tx.category, tx.description, tx.direction],
    );
  }

  const budget: Array<[number, string, number, number]> = [
    [2025, "Rancho (sheet-totaalpost)", 20000, 1],
    [2025, "Loon Junior", 2400, 2],
    [2025, "Loon Bewaker", 1200, 3],
    [2025, "Waterput / graafkosten", 600, 4],
    [2026, "Loon Junior", 2400, 1],
    [2026, "Loon Bewaker", 2400, 2],
    [2026, "Infinity pool", 5000, 3],
    [2026, "Zonnepanelen / accu's", 10000, 4],
    [2026, "Waterput / graafkosten", 1000, 5],
    [2026, "Healing space", 1000, 6],
    [2026, "Theater space", 1000, 7],
    [2027, "Loon Junior", 2400, 1],
    [2027, "Loon Bewaker", 2400, 2],
  ];
  for (const [year, label, planned, order] of budget) {
    await sql(
      `insert into budget_items (id, year, label, planned_usd, sort_order)
       values ($1, $2, $3, $4, $5)`,
      [newId(), year, label, planned, order],
    );
  }

  const erlingId = newId();
  await sql(
    `insert into meetings (id, meeting_date, title, attendees, body)
     values ($1, $2, $3, $4, $5)`,
    [
      erlingId,
      "2024-08-20",
      "Vergadering met Erling (advocaat)",
      "Veer, Tom, Margot, Ed",
      `## Context
Gesprek met Erling over rechtsvorm en residentie op Ometepe.

## Cooperativa
Niet mogelijk voor buitenlanders (belastingvoordeel alleen voor Nicaraguanen). Cooperativa valt af.

## Sociedad Anónima
- Board: minimaal 3, maximaal 6 personen.
- President moet Nicaraguan zijn; overige boardleden en aandeelhouders mogen buitenlanders zonder residentie zijn.
- Voordeel: partners zijn geregistreerde shareholders.
- Bij opbrengsten volgt belasting (gemeente ~1%, overheid ~15% over winst; maandelijks aangeven).

## Residentie (rentenier/gepensioneerde)
Voordelen: o.a. geen importbelasting auto/container, bankrekening, niet elke 3 maanden het land uit.
Nadelen: 2×/jaar naar Managua verlengen; minimaal ~6 maanden op het eiland (mogelijk later 10); officieel geen lokaal inkomen als rentenier.

## Open
Details bankrekening, INTUR en verdere SA-stappen met de groep afronden.`,
    ],
  );

  const yvesId = newId();
  await sql(
    `insert into meetings (id, meeting_date, title, attendees, body)
     values ($1, $2, $3, $4, $5)`,
    [
      yvesId,
      "2024-08-21",
      "Gesprek met Yves (El Pital)",
      "Veer, Tom, Margot",
      `## Elektriciteit
Op El Pital ~$1000/maand (veel koelvermogen/huisjes). Solar scheelt ~30% en helpt bij power cuts; generator als backup. Hoofdconnectie + verdere verdeling.

## Water
Carbon filters werken goed. Tanks nodig bij toevoerstops (droog seizoen feb–apr). Bron/put + opslag voor irrigatie. Biodigester of septic tank (lange ledigingscyclus bij beperkt aantal huisjes).

## Bouwen
- Geen dagelijkstarief; duidelijk contract; materiaal via betrouwbare leverancier; niet alles vooraf (bv. 50%).
- Leem vooral in droge seizoen; palmblad beperkt houdbaar zonder chemie.
- Aanbevolen werkers: o.a. Javier; mensen van de supermarkt-bouw.

## Bron
Sheet-tab “Verslag Yves” — samenvatting; details later aanvullen.`,
    ],
  );

  await sql(
    `insert into action_items (id, meeting_id, title, owner, due_date, done) values
      ($1, $5, 'Maintaining the land (2×/dag water + schoonhouden)', 'Junior', null, false),
      ($2, $5, 'Simple building voor elektriciteit', 'Junior', null, false),
      ($3, $5, 'Small tasks / wordvoering Chilimate', 'Junior', null, false),
      ($4, $6, 'SA / residentie-vervolgstappen met groep vastleggen', 'Admin', null, false)`,
    [newId(), newId(), newId(), newId(), erlingId, yvesId],
  );
}
