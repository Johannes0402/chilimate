/**
 * Idempotent import of nicarevolut.xlsx into contributions + transactions.
 * Usage: DATABASE_URL=... node scripts/import-nicarevolut.mjs
 *
 * Descriptions / notes are prefixed with "nicarevolut:" so re-runs skip duplicates.
 * Open inconsistencies are written to settings.nicarevolut_open_items for later correction.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";

const PREFIX = "nicarevolut:";
const FX = 1.15; // sheet note: Revolut EUR→USD approx; amounts already in USD

const OPEN_ITEMS = [
  "Ferry: topsamenvatting sheet = $930, Revolut-inregels = $230+$200=$430 → geboekt $430 (Revolut). Corrigeer contribution/kas als $930 klopt.",
  "Michel: topsamenvatting sheet = $230, Revolut-inregel = $200 → geboekt $200 (Revolut). Corrigeer als $230 klopt.",
  "Tom: open posten zonder bedrag overgeslagen — 'deur rancho Tom' en 'afmaken vloer keuken Tom'.",
  "December-ronde $1500 per unit nog niet geboekt (alleen beleidsnoot in sheet).",
  "Lening Marius voorland €13.800 — aflossing vanaf 01-01-2027 door alle investeerders binnen 24 maanden, inclusief 3% rente over het openstaande bedrag; niet te compenseren. USD via live EUR-koers.",
  "Instap nieuwe mensen: €15.000 / 24 maanden + €2.400 / 12 maanden servicekosten is bevestigd en als target gezet (USD via actuele EUR-koers).",
].join("\n");

/** Map sheet person label → investors.display_name fragment */
const PERSON_MAP = {
  niels: "Niels/Eric/Joris",
  veer: "Veer/Margot",
  michel: "Michel",
  ferry: "Ferry/Yashodra",
  tom: "Tom",
};

const CONTRIBUTIONS = [
  {
    person: "niels",
    amount: 1035,
    date: "2026-06-01",
    note: `${PREFIX}Juni 2026 inleg (€900≈$1035). Bron: topsamenvatting + Revolut-in.`,
  },
  {
    person: "veer",
    amount: 1035,
    date: "2026-06-01",
    note: `${PREFIX}Juni 2026 inleg (€900≈$1035). Bron: topsamenvatting + Revolut-in.`,
  },
  {
    person: "michel",
    amount: 200,
    date: "2026-06-01",
    note: `${PREFIX}Juni 2026 deel-inleg via Revolut $200. INCONSISTENT met topsamenvatting $230 — later corrigeren indien nodig.`,
  },
  {
    person: "ferry",
    amount: 430,
    date: "2026-06-01",
    note: `${PREFIX}Juni 2026 deel-inleg via Revolut $230+$200=$430. INCONSISTENT met topsamenvatting $930 — later corrigeren indien nodig.`,
  },
];

/** Revolut ledger: in / uit already in USD */
const REVOLUT_ROWS = [
  { dir: "in", amount: 1035, desc: "niels", paid: "Niels", date: "2026-06-01", cat: "Inleg/Revolut" },
  { dir: "uit", amount: 57, desc: "schoonmaak land", paid: "Revolut", date: "2025-07-17", cat: "Terrein", bon: true },
  { dir: "uit", amount: 575, desc: "vloer rest en keuken", paid: "Revolut", date: "2025-07-20", cat: "Bouw", bon: false },
  { dir: "uit", amount: 207, desc: "loon jr juli", paid: "Revolut", date: "2025-07-31", cat: "Arbeid", bon: false },
  { dir: "uit", amount: 86, desc: "schoonmaak 17 juli", paid: "Revolut", date: "2025-07-17", cat: "Terrein", bon: true },
  { dir: "in", amount: 230, desc: "ferry", paid: "Ferry", date: "2026-06-01", cat: "Inleg/Revolut" },
  { dir: "in", amount: 1035, desc: "veer", paid: "Veer", date: "2026-06-01", cat: "Inleg/Revolut" },
  { dir: "uit", amount: 725, desc: "vloer rest en keuken", paid: "Revolut", date: "2025-08-01", cat: "Bouw", bon: true },
  { dir: "uit", amount: 200, desc: "loon augustus 2026 jr", paid: "Revolut", date: "2026-08-01", cat: "Arbeid", bon: false },
  { dir: "uit", amount: 75, desc: "schoonmaak land", paid: "Revolut", date: "2025-08-15", cat: "Terrein", bon: true },
  { dir: "uit", amount: 45, desc: "schoonmaak land", paid: "Revolut", date: "2025-08-20", cat: "Terrein", bon: true },
  { dir: "in", amount: 200, desc: "michel", paid: "Michel", date: "2026-06-15", cat: "Inleg/Revolut" },
  { dir: "in", amount: 200, desc: "ferry", paid: "Ferry", date: "2026-06-15", cat: "Inleg/Revolut" },
  { dir: "uit", amount: 200, desc: "loon dennis", paid: "Revolut", date: "2025-09-01", cat: "Arbeid", bon: true },
  { dir: "uit", amount: 132, desc: "muurtje keuken", paid: "Revolut", date: "2025-09-05", cat: "Bouw", bon: true },
  { dir: "uit", amount: 30, desc: "belasting water", paid: "Revolut", date: "2025-09-10", cat: "Onkosten", bon: true },
  { dir: "uit", amount: 30, desc: "etentje werkers", paid: "Revolut", date: "2025-09-12", cat: "Onkosten", bon: false },
  { dir: "uit", amount: 200, desc: "loon Denis okt via ing", paid: "ING/Revolut", date: "2025-10-01", cat: "Arbeid", bon: true },
  { dir: "uit", amount: 150, desc: "landcleaning via ing", paid: "ING/Revolut", date: "2025-10-15", cat: "Terrein", bon: true },
  { dir: "uit", amount: 200, desc: "loon Denis nov via ing", paid: "ING/Revolut", date: "2025-11-01", cat: "Arbeid", bon: true },
  { dir: "uit", amount: 200, desc: "loon Denis dec via ing", paid: "ING/Revolut", date: "2025-12-01", cat: "Arbeid", bon: true },
];

const TOM_VOORGESCHOTEN = [
  { amount: 330, desc: "vloer installatie kosten", date: "2026-06-01", bon: false },
  { amount: 10, desc: "generator benzine", date: "2026-06-01", bon: false },
  { amount: 135, desc: "eind afrekening vloer", date: "2026-06-01", bon: false },
  { amount: 90, desc: "overige werk vloer", date: "2026-06-01", bon: false },
  { amount: 10, desc: "campestre werk bespreking", date: "2026-06-01", bon: false },
  { amount: 120, desc: "schoonmaak en wateren land mei", date: "2026-05-15", bon: false },
  { amount: 85, desc: "schoonmaak land juni", date: "2026-06-10", bon: true },
  { amount: 50, desc: "schoonmaak land juni", date: "2026-06-20", bon: true },
  { amount: 30, desc: "water", date: "2026-06-25", bon: true },
];

function pgClientConfig(rawUrl) {
  const isSupabase = /supabase\.(co|com)|pooler\.supabase/i.test(rawUrl);
  if (!isSupabase) {
    return { connectionString: rawUrl, connectionTimeoutMillis: 20_000 };
  }
  const parsed = new URL(rawUrl);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("uselibpqcompat");
  return {
    connectionString: parsed.toString(),
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 20_000,
  };
}

function categoryForTom(desc) {
  const d = desc.toLowerCase();
  if (d.includes("schoonmaak") || d.includes("wateren") || d.includes("land")) return "Terrein";
  if (d.includes("vloer") || d.includes("keuken") || d.includes("muurtje")) return "Bouw";
  if (d.includes("rancho")) return "Rancho";
  if (d.includes("water")) return "Water";
  if (d.includes("land") || d.includes("lease")) return "Land";
  if (d.includes("benzine") || d.includes("campestre") || d.includes("water")) return "Onkosten";
  return "Onkosten";
}

const url = process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim() || "";
if (!url) {
  console.error("DATABASE_URL (or DATABASE_URL_UNPOOLED) is required");
  process.exit(1);
}

const client = new pg.Client(pgClientConfig(url));
await client.connect();

try {
  await client.query("begin");

  const investors = (
    await client.query("select id, display_name, notes, active from investors")
  ).rows;
  const byName = (fragment) => {
    const row = investors.find((i) =>
      i.display_name.toLowerCase().includes(fragment.toLowerCase().split("/")[0]),
    );
    if (!row) throw new Error(`Investor not found for ${fragment}`);
    return row;
  };

  // 1) Deactivate Edje/Karuna (keep contributions)
  const edje = investors.find((i) =>
    i.display_name.toLowerCase().includes("edje"),
  );
  if (edje && edje.active) {
    await client.query("update investors set active = false where id = $1", [
      edje.id,
    ]);
    console.log("deactivated Edje/Karuna");
  } else {
    console.log("Edje/Karuna already inactive or missing");
  }

  // 2) "Nieuwe mensen (open plek)" is fictional — no real capital either
  const openPlek = investors.find((i) =>
    i.display_name.toLowerCase().includes("nieuwe mensen") ||
    i.display_name.toLowerCase().includes("open plek"),
  );
  if (openPlek) {
    const del = await client.query(
      "delete from contributions where investor_id = $1",
      [openPlek.id],
    );
    await client.query(
      `update investors
       set active = false, target_usd = 0, target_eur = null,
           notes = 'Fictieve open plek — geen echte inleg; verborgen.'
       where id = $1`,
      [openPlek.id],
    );
    console.log(
      `removed fictional Nieuwe mensen (open plek); deleted ${del.rowCount} contribution(s)`,
    );
  }

  // Inconsistency flags on Ferry / Michel investor notes
  for (const [key, text] of [
    [
      "ferry",
      `${PREFIX}OPEN: topsamenvatting $930 vs Revolut-in $430 — contribution geboekt op $430. Corrigeer later indien nodig.`,
    ],
    [
      "michel",
      `${PREFIX}OPEN: topsamenvatting $230 vs Revolut-in $200 — contribution geboekt op $200. Corrigeer later indien nodig.`,
    ],
  ]) {
    const inv = byName(PERSON_MAP[key]);
    if (!inv.notes.includes(`${PREFIX}OPEN`)) {
      const note = [inv.notes?.trim() || "", text].filter(Boolean).join("\n");
      await client.query("update investors set notes = $2 where id = $1", [
        inv.id,
        note.slice(0, 2000),
      ]);
      inv.notes = note;
    }
  }

  // 3) Contributions
  let contribInserted = 0;
  for (const row of CONTRIBUTIONS) {
    const inv = byName(PERSON_MAP[row.person]);
    const exists = await client.query(
      `select 1 from contributions where investor_id = $1 and note like $2 limit 1`,
      [inv.id, `${PREFIX}%${row.person === "ferry" ? "430" : row.amount}%`],
    );
    // More precise: match exact note prefix + amount
    const existsExact = await client.query(
      `select 1 from contributions where note = $1 limit 1`,
      [row.note],
    );
    if (existsExact.rowCount > 0 || exists.rowCount > 0) {
      console.log("skip contribution", row.person, row.amount);
      continue;
    }
    await client.query(
      `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
       values ($1,$2,$3,'USD',$3,$4,$5)`,
      [randomUUID(), inv.id, row.amount, row.date, row.note],
    );
    contribInserted++;
  }
  console.log("contributions inserted", contribInserted);

  // 4) Revolut transactions
  let txInserted = 0;
  for (const row of REVOLUT_ROWS) {
    const description = `${PREFIX}revolut ${row.dir} ${row.desc}`.slice(0, 2000);
    const exists = await client.query(
      `select 1 from transactions where description = $1 and amount_usd = $2 and direction = $3 limit 1`,
      [description, row.amount, row.dir],
    );
    if (exists.rowCount > 0) {
      console.log("skip tx", description);
      continue;
    }
    await client.query(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at)
       values ($1,$2,'USD',$3,$2,$4,$5,'kas',$6,'approved',$7,$8,null,null,now())`,
      [
        randomUUID(),
        row.amount,
        FX,
        row.cat,
        description,
        row.dir,
        row.paid,
        row.date,
      ],
    );
    txInserted++;
  }
  console.log("revolut txs inserted", txInserted);

  // 5) Tom voorgeschoten
  let tomInserted = 0;
  for (const row of TOM_VOORGESCHOTEN) {
    const description = `${PREFIX}tom voorgeschoten ${row.desc}`.slice(0, 2000);
    const exists = await client.query(
      `select 1 from transactions where description = $1 and amount_usd = $2 limit 1`,
      [description, row.amount],
    );
    if (exists.rowCount > 0) {
      console.log("skip tom", description);
      continue;
    }
    await client.query(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date, created_by, approved_by, approved_at)
       values ($1,$2,'USD',$3,$2,$4,$5,'voorgeschoten','uit','approved','Tom',$6,null,null,now())`,
      [
        randomUUID(),
        row.amount,
        FX,
        categoryForTom(row.desc),
        description,
        row.date,
      ],
    );
    tomInserted++;
  }
  console.log("tom voorgeschoten inserted", tomInserted);

  // 6) Settings: open items + import meta
  await client.query(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    ["nicarevolut_open_items", OPEN_ITEMS],
  );
  await client.query(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [
      "import_notes",
      "nicarevolut.xlsx geïmporteerd als aanvulling (niet vervanging van oude sheet). Zie nicarevolut_open_items voor open correcties.",
    ],
  );
  await client.query(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [
      "notes_land_loan",
      "Voorland gekocht met lening Marius €13.800. Aflossing vanaf 01-01-2027 door alle investeerders binnen 24 maanden, inclusief 3% rente over het openstaande bedrag. Totaal €14.231,28. Niet te compenseren. USD via live EUR-koers. (Beleidsnoot uit nicarevolut.)",
    ],
  );
  await client.query(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    ["data_import_version", "nicarevolut_v1"],
  );

  // Verify sums
  const sums = await client.query(
    `select
       coalesce(sum(case when direction='uit' and funding='kas' and description like 'nicarevolut:revolut%' then amount_usd end),0) as revolut_uit,
       coalesce(sum(case when direction='in' and funding='kas' and description like 'nicarevolut:revolut%' then amount_usd end),0) as revolut_in,
       coalesce(sum(case when funding='voorgeschoten' and description like 'nicarevolut:tom%' then amount_usd end),0) as tom_voor
     from transactions where status='approved'`,
  );
  console.log("verify", sums.rows[0]);
  console.log("expected revolut uit≈3112 in≈2700 tom≈860");

  await client.query("commit");
  console.log("done");
} catch (error) {
  await client.query("rollback");
  console.error(error);
  process.exitCode = 1;
} finally {
  await client.end();
}
