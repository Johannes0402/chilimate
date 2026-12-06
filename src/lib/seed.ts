import { sql } from "./db";
import { hashPassword } from "./auth";

const DEFAULT_PASSWORD = "Chilimate2026!";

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
  await sql(
    `insert into settings (key, value) values ('annual_community_due_usd', '2500')
     on conflict (key) do nothing`,
  );
  await sql(
    `insert into settings (key, value) values ('community_dues_start_year', '2027')
     on conflict (key) do nothing`,
  );
  await sql(
    `insert into settings (key, value) values ('community_name', 'Chilimate / New Earth')
     on conflict (key) do nothing`,
  );
  await sql(
    `insert into settings (key, value) values ('fx_eur_usd', '1.10')
     on conflict (key) do nothing`,
  );
}

async function runSeed() {
  await ensureSettings();
  const existing = await sql<{ count: string }>("select count(*)::text as count from users");
  if (Number(existing[0]?.count ?? 0) > 0) return;

  const passwordHash = await hashPassword(DEFAULT_PASSWORD);

  await sql(
    `insert into users (email, name, role, password_hash) values
      ($1, $2, 'admin', $3),
      ($4, $5, 'admin', $3)`,
    [
      "tessafrunt@proton.me",
      "Tessa",
      passwordHash,
      "johannes0402@proton.me",
      "Johannes",
    ],
  );

  await sql(
    `insert into settings (key, value) values ('default_password_hint', $1)
     on conflict (key) do update set value = excluded.value`,
    [DEFAULT_PASSWORD],
  );

  const investors: Array<[string, number, string, number]> = [
    ["Tom", 11000, "Tickets/onkosten historisch apart geboekt.", 1],
    ["Niels / Eric / Joris", 11000, "", 2],
    ["Michel", 11000, "Extra land aankoop $4000 met Tom — open vraag of dit in community komt.", 3],
    ["Rianne", 11000, "", 4],
    ["Ferry / Yashodra", 11000, "", 5],
    ["Edje / Karuna", 11000, "", 6],
    ["Veer / Margot", 11000, "", 7],
    ["Nieuwe plek (open)", 14300, "Gereserveerd voor nieuwe deelnemer(s).", 8],
  ];

  for (const [name, target, notes, order] of investors) {
    await sql(
      `insert into investors (display_name, target_usd, notes, sort_order)
       values ($1, $2, $3, $4)`,
      [name, target, notes, order],
    );
  }

  const rows = await sql<{ id: string; display_name: string }>(
    "select id, display_name from investors order by sort_order",
  );
  const byName = Object.fromEntries(rows.map((r) => [r.display_name, r.id]));

  const contributions: Array<[string, number, string]> = [
    ["Tom", 2446, "1e inleg"],
    ["Tom", 8555, "Extra inleg"],
    ["Niels / Eric / Joris", 5500, "1e inleg"],
    ["Niels / Eric / Joris", 7600, "Extra inleg"],
    ["Michel", 3300, "1e inleg"],
    ["Michel", 12743, "Extra inleg"],
    ["Rianne", 4950, "1e inleg"],
    ["Rianne", 4400, "Extra inleg"],
    ["Ferry / Yashodra", 5500, "1e inleg"],
    ["Ferry / Yashodra", 5126, "Extra inleg"],
    ["Edje / Karuna", 5500, "1e inleg"],
    ["Edje / Karuna", 5700, "Extra inleg"],
    ["Veer / Margot", 5500, "1e inleg"],
    ["Veer / Margot", 5500, "Extra inleg"],
    ["Nieuwe plek (open)", 6600, "Deels ontvangen"],
  ];

  for (const [name, amount, note] of contributions) {
    const id = byName[name];
    if (!id) continue;
    await sql(
      `insert into contributions (investor_id, amount, currency, amount_usd, contributed_on, note)
       values ($1, $2, 'USD', $2, '2024-06-01', $3)`,
      [id, amount, note],
    );
  }

  // Opening cash + major approved outflows from Balans sheet (USD)
  const txs: Array<[number, string, string, string, string, string]> = [
    [1859.5, "Overig", "Opening kasstand uit sheet", "kas", "in", "Community"],
    [35196, "Land / lease", "Land / lease", "kas", "uit", "Community"],
    [14375, "Land / lease", "Extra land boven", "kas", "uit", "Community"],
    [4000, "Land / lease", "Land / koop (Tom + Michel)", "kas", "uit", "Tom / Michel"],
    [700, "Land / lease", "Extra land huur 5 jaar (vanaf 2025)", "kas", "uit", "Community"],
    [9832, "Bouw / Rancho", "Bouw Rancho", "kas", "uit", "Community"],
    [12211, "Bouw / Rancho", "Bouw Rancho / Byron", "kas", "uit", "Community"],
    [660, "Water", "Water aanleggen", "kas", "uit", "Community"],
    [652, "Water", "Waterput", "kas", "uit", "Community"],
    [1304, "Gereedschap", "Gereedschap", "kas", "uit", "Community"],
    [300, "Onderhoud terrein", "Boom / Chilimate", "kas", "uit", "Community"],
    [810, "Onderhoud terrein", "Opbouw tuin / land", "kas", "uit", "Community"],
    [15, "Onderhoud terrein", "Bamboe", "kas", "uit", "Community"],
    [300, "Admin / juridisch", "Advocaat / Sociedad Anonima", "kas", "uit", "Community"],
    [160, "Donaties", "Donaties", "kas", "uit", "Community"],
    [90, "Admin / juridisch", "Architect Helena", "kas", "uit", "Community"],
    [3300, "Reis / onkosten", "Tickets Tom", "kas", "uit", "Tom"],
    [351.5, "Reis / onkosten", "Onkosten Tom", "kas", "uit", "Tom"],
    [179.75, "Admin / juridisch", "Admin. kosten", "kas", "uit", "Community"],
    [20, "Admin / juridisch", "Belasting", "kas", "uit", "Community"],
    [67, "Overig", "Benzine", "kas", "uit", "Community"],
    [70.25, "Water", "Leiding water", "kas", "uit", "Community"],
    [19, "Elektriciteit", "Electriciteit", "kas", "uit", "Community"],
    [1471.5, "Overig", "Koersverschillen / kosten", "kas", "uit", "Community"],
    [5057.5, "Arbeid", "Junior", "kas", "uit", "Community"],
    [2642, "Arbeid", "Jongens", "kas", "uit", "Community"],
    [25, "Gereedschap", "Huur gereedschap bewerking land", "kas", "uit", "Community"],
    [755, "Arbeid", "Bewaker", "kas", "uit", "Community"],
    [29, "Arbeid", "Diverse werkzaamheden", "kas", "uit", "Community"],
    [168, "Arbeid", "Diverse onkosten jongens", "kas", "uit", "Community"],
    [7700, "Lening", "Lening aan Duco en Pieter (open)", "kas", "uit", "Community"],
  ];

  for (const [amount, category, description, funding, direction, paidBy] of txs) {
    await sql(
      `insert into transactions
        (amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date)
       values ($1, 'USD', 1.10, $1, $2, $3, $4, $5, 'approved', $6, '2024-12-31')`,
      [amount, category, description, funding, direction, paidBy],
    );
  }

  // Recent bonnetjes sample as approved
  const bons: Array<[string, number, string, string]> = [
    ["2025-08-16", 47.5, "Water", "Waterput / terrein (bon)"],
    ["2025-07-14", 400, "Arbeid", "Salaris Junior"],
    ["2025-07-20", 60, "Gereedschap", "Huur generator"],
    ["2025-12-06", 555, "Arbeid", "Terrein + koffie + Junior"],
    ["2026-03-22", 884, "Arbeid", "Terrein, security, elektriciteit, Junior"],
  ];
  for (const [date, amount, category, description] of bons) {
    await sql(
      `insert into transactions
        (amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date)
       values ($1, 'USD', 1.10, $1, $2, $3, 'kas', 'uit', 'approved', 'Tom / Michel / Ferry', $4)`,
      [amount, category, description, date],
    );
  }

  const budget: Array<[number, string, number, number]> = [
    [2025, "Loon Junior", 2400, 1],
    [2025, "Loon bewaker", 1200, 2],
    [2025, "Waterput / graafkosten", 600, 3],
    [2026, "Rancho", 20000, 1],
    [2026, "Loon Junior", 2400, 2],
    [2026, "Loon bewaker", 2400, 3],
    [2026, "Infinity pool", 5000, 4],
    [2026, "Zonnepanelen / accu's", 10000, 5],
    [2026, "Waterput / graafkosten", 1000, 6],
    [2026, "Healing space", 1000, 7],
    [2026, "Theater space", 1000, 8],
    [2027, "Loon Junior", 2400, 1],
    [2027, "Loon bewaker", 2400, 2],
  ];
  for (const [year, label, planned, order] of budget) {
    await sql(
      `insert into budget_items (year, label, planned_usd, sort_order) values ($1, $2, $3, $4)`,
      [year, label, planned, order],
    );
  }

  const erling = await sql<{ id: string }>(
    `insert into meetings (meeting_date, title, attendees, body)
     values ($1, $2, $3, $4) returning id`,
    [
      "2024-08-20",
      "Vergadering met Erling (advocaat)",
      "Veer, Tom, Margot, Ed",
      `## Vragen
- Hoe werkt een cooperativa?
- Andere bedrijfsvormen / residentie?

## Antwoorden
- Cooperativa is niet mogelijk voor buitenlanders (belastingvoordeel alleen voor Nicaraguanen).
- Alternatief: Sociedad Anonima — board min. 3, max. 6; president moet Nicaraguaan zijn; aandeelhouders hoeven geen resident te zijn.
- Bij opbrengsten: belasting (o.a. 1% gemeente, 15% overheid maandelijks over winst; jaarlijks 30% over winst + 1% over waarde huisjes; INTUR ~2% bij verhuur).
- Residentie kan ook zonder bedrijf (rentier / pensioen / inkomen vanaf 45).
- Quota Figa = eenmanszaak, lager belastingprofiel.
- Geen bedrijf opzetten is ook een serieuze optie (advies Yves / onder de radar).

## Residentie
Voordelen: importvrijstelling auto/container, bankrekening, niet elke 3 maanden het land uit.
Nadelen: 2x/jaar Managua, min. 6 maanden aanwezigheid, als rentier/gepensioneerd officieel geen inkomen op het eiland.`,
    ],
  );

  await sql(
    `insert into action_items (meeting_id, title, owner, due_date, done) values
      ($1, 'Besluit bedrijfsvorm (SA / geen bedrijf / Quota Figa)', 'Community', '2024-09-30', false),
      ($1, 'Uitzoeken bankrekening-opties zonder cooperativa', 'Tom / Margot', '2024-09-15', false)`,
    [erling[0].id],
  );

  const yves = await sql<{ id: string }>(
    `insert into meetings (meeting_date, title, attendees, body)
     values ($1, $2, $3, $4) returning id`,
    [
      "2024-08-21",
      "Gesprek met Yves (El Pital)",
      "Veer, Tom, Margot",
      `## Elektriciteit
- Kosten vallen mee relatief; El Pital ~$1000/maand met groot verbruik.
- Solar scheelt ~30% en helpt bij power cuts; generator als backup.

## Water
- Carbon filters werken goed.
- Tanks nodig (droog seizoen feb–apr).
- Biodigester of septic tank voor afvalwater.

## Bouwen
- Geen dagelijks bedrag betalen.
- Duidelijk contract; 50% vooraf; materiaal via betrouwbare leverancier.
- Javier = goede werker.
- Leem oké in droog seizoen; palmbladeren duurzaamheid beperkt.`,
    ],
  );

  await sql(
    `insert into action_items (meeting_id, title, owner, due_date, done) values
      ($1, 'Solar vs generator als backup uitwerken', 'Technische werkgroep', '2025-01-31', false),
      ($1, 'Watersysteem (filters + tanks) specificeren voor huisjes', 'Junior / Tom', '2025-03-01', false)`,
    [yves[0].id],
  );
}

export { DEFAULT_PASSWORD };
