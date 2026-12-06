import { sql } from "./db";
import { newId } from "./ids";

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
  const existing = await sql<{ count: string }>(
    "select count(*)::text as count from investors",
  );
  if (Number(existing[0]?.count ?? 0) > 0) return;

  // Sample/demo data only — not real investor identities or legal notes.
  const investors: Array<[string, number, string, number]> = [
    ["Unit Alpha", 11000, "Voorbeeldunit voor demo.", 1],
    ["Unit Bravo", 11000, "", 2],
    ["Unit Charlie", 11000, "", 3],
    ["Unit Delta", 11000, "", 4],
    ["Unit Echo", 11000, "", 5],
    ["Unit Foxtrot", 11000, "", 6],
    ["Unit Golf", 11000, "", 7],
    ["Open plek", 14300, "Gereserveerd voor nieuwe deelnemer(s).", 8],
  ];

  const investorIds: Record<string, string> = {};
  for (const [name, target, notes, order] of investors) {
    const id = newId();
    investorIds[name] = id;
    await sql(
      `insert into investors (id, display_name, target_usd, notes, sort_order)
       values ($1, $2, $3, $4, $5)`,
      [id, name, target, notes, order],
    );
  }

  const contributions: Array<[string, number, string]> = [
    ["Unit Alpha", 5500, "1e inleg"],
    ["Unit Alpha", 5500, "Extra inleg"],
    ["Unit Bravo", 5500, "1e inleg"],
    ["Unit Bravo", 4500, "Extra inleg"],
    ["Unit Charlie", 8000, "1e inleg"],
    ["Unit Delta", 4000, "1e inleg"],
    ["Unit Echo", 11000, "Volledige inleg"],
    ["Unit Foxtrot", 6000, "1e inleg"],
    ["Unit Golf", 11000, "Volledige inleg"],
    ["Open plek", 3000, "Deels ontvangen"],
  ];

  for (const [name, amount, note] of contributions) {
    const investorId = investorIds[name];
    if (!investorId) continue;
    await sql(
      `insert into contributions (id, investor_id, amount, currency, amount_usd, contributed_on, note)
       values ($1, $2, $3, 'USD', $3, '2025-01-15', $4)`,
      [newId(), investorId, amount, note],
    );
  }

  const txs: Array<[number, string, string, string, string, string]> = [
    [2500, "Overig", "Opening kasstand (voorbeeld)", "kas", "in", "Community"],
    [12000, "Land / lease", "Landkosten (voorbeeld)", "kas", "uit", "Community"],
    [8500, "Bouw / Rancho", "Bouwpost (voorbeeld)", "kas", "uit", "Community"],
    [1200, "Water", "Waterproject (voorbeeld)", "kas", "uit", "Community"],
    [3200, "Arbeid", "Terreinonderhoud (voorbeeld)", "kas", "uit", "Community"],
    [450, "Gereedschap", "Gereedschap (voorbeeld)", "kas", "uit", "Community"],
    [180, "Admin / juridisch", "Adminkosten (voorbeeld)", "kas", "uit", "Community"],
  ];

  for (const [amount, category, description, funding, direction, paidBy] of txs) {
    await sql(
      `insert into transactions
        (id, amount, currency, fx_rate, amount_usd, category, description, funding, direction, status, paid_by_name, transaction_date)
       values ($1, $2, 'USD', 1.10, $2, $3, $4, $5, $6, 'approved', $7, '2025-06-01')`,
      [newId(), amount, category, description, funding, direction, paidBy],
    );
  }

  const budget: Array<[number, string, number, number]> = [
    [2025, "Loon onderhoud", 2400, 1],
    [2025, "Water / infrastructuur", 1000, 2],
    [2026, "Community space", 8000, 1],
    [2026, "Zonnepanelen", 10000, 2],
    [2026, "Loon onderhoud", 2400, 3],
    [2027, "Loon onderhoud", 2400, 1],
  ];
  for (const [year, label, planned, order] of budget) {
    await sql(
      `insert into budget_items (id, year, label, planned_usd, sort_order) values ($1, $2, $3, $4, $5)`,
      [newId(), year, label, planned, order],
    );
  }

  const meetingId = newId();
  await sql(
    `insert into meetings (id, meeting_date, title, attendees, body)
     values ($1, $2, $3, $4, $5)`,
    [
      meetingId,
      "2025-08-01",
      "Voorbeeldvergadering community",
      "Unit Alpha, Unit Bravo",
      `## Agenda
- Kasstand en openstaande inleg
- Prioriteiten bouw / land
- Actiepunten tot volgende meeting

## Besluiten
- Demo-notulen: vervang dit door jullie echte verslagen.
- Jaarbijdrage start in 2027: $2500 per unit (of maandelijks /12).`,
    ],
  );

  await sql(
    `insert into action_items (id, meeting_id, title, owner, due_date, done) values
      ($1, $4, 'Echte vergaderverslagen toevoegen', 'Admin', '2025-09-01', false),
      ($2, $4, 'Kasboek controleren met actuele bonnen', 'Admin', '2025-09-15', false),
      ($3, $4, 'Investeerder-accounts uitnodigen', 'Admin', null, false)`,
    [newId(), newId(), newId(), meetingId],
  );
}
