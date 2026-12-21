import { sql } from "@/lib/db";

export const DATA_DUMP_VERSION = 1 as const;

const TABLE_ORDER = [
  "users",
  "settings",
  "investors",
  "contributions",
  "transactions",
  "budget_items",
  "meetings",
  "action_items",
  "community_dues",
  "password_reset_requests",
  "login_throttle",
  "transaction_receipts",
] as const;

export type DumpTable = (typeof TABLE_ORDER)[number];

export type DataDump = {
  version: typeof DATA_DUMP_VERSION;
  exportedAt: string;
  tables: Record<DumpTable, Record<string, unknown>[]>;
};

function encodeReceiptRow(row: Record<string, unknown>) {
  const data = row.data;
  let dataBase64 = "";
  if (Buffer.isBuffer(data)) {
    dataBase64 = data.toString("base64");
  } else if (data instanceof Uint8Array) {
    dataBase64 = Buffer.from(data).toString("base64");
  } else if (typeof data === "string") {
    // pg may return hex (\x...) or base64 depending on driver settings
    if (data.startsWith("\\x")) {
      dataBase64 = Buffer.from(data.slice(2), "hex").toString("base64");
    } else {
      dataBase64 = data;
    }
  } else if (data && typeof data === "object" && "type" in data) {
    const maybe = data as { type?: string; data?: number[] };
    if (Array.isArray(maybe.data)) {
      dataBase64 = Buffer.from(maybe.data).toString("base64");
    }
  }
  const { data: _omit, ...rest } = row;
  return { ...rest, data_base64: dataBase64 };
}

export async function exportDataDump(): Promise<DataDump> {
  const tables = {} as DataDump["tables"];
  for (const name of TABLE_ORDER) {
    if (name === "transaction_receipts") {
      const rows = await sql<Record<string, unknown>>(
        `select transaction_id, filename, mime_type, data, size_bytes, created_at
         from transaction_receipts`,
      );
      tables[name] = rows.map((row) => encodeReceiptRow(row));
      continue;
    }
    tables[name] = await sql<Record<string, unknown>>(`select * from ${name}`);
  }
  return {
    version: DATA_DUMP_VERSION,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

function asRows(dump: DataDump, name: DumpTable) {
  const rows = dump.tables?.[name];
  return Array.isArray(rows) ? rows : [];
}

export async function importDataDump(dump: DataDump): Promise<{
  counts: Record<string, number>;
}> {
  if (!dump || dump.version !== DATA_DUMP_VERSION || !dump.tables) {
    throw new Error("Ongeldige of verouderde data-export.");
  }

  const counts: Record<string, number> = {};

  // Clear in reverse FK order, then insert in forward order.
  await sql(`truncate table
    transaction_receipts,
    password_reset_requests,
    login_throttle,
    community_dues,
    action_items,
    meetings,
    budget_items,
    contributions,
    transactions,
    investors,
    settings,
    users
    restart identity cascade`);

  for (const name of TABLE_ORDER) {
    const rows = asRows(dump, name);
    counts[name] = rows.length;
    if (rows.length === 0) continue;

    if (name === "users") {
      for (const row of rows) {
        await sql(
          `insert into users (
             id, email, name, role, password_hash, created_at,
             active, failed_login_count, locked_at
           ) values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()),
                     coalesce($7::boolean, true), coalesce($8::int, 0), $9::timestamptz)
           on conflict (id) do update set
             email = excluded.email,
             name = excluded.name,
             role = excluded.role,
             password_hash = excluded.password_hash,
             active = excluded.active,
             failed_login_count = excluded.failed_login_count,
             locked_at = excluded.locked_at`,
          [
            row.id,
            row.email,
            row.name,
            row.role,
            row.password_hash,
            row.created_at ?? null,
            row.active ?? true,
            row.failed_login_count ?? 0,
            row.locked_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "settings") {
      for (const row of rows) {
        await sql(
          `insert into settings (key, value) values ($1,$2)
           on conflict (key) do update set value = excluded.value`,
          [row.key, row.value],
        );
      }
      continue;
    }

    if (name === "investors") {
      for (const row of rows) {
        await sql(
          `insert into investors (
             id, display_name, target_usd, notes, active, sort_order, created_at, target_eur
           ) values ($1,$2,$3,$4,coalesce($5::boolean,true),coalesce($6::int,0),
                     coalesce($7::timestamptz, now()), $8)
           on conflict (id) do nothing`,
          [
            row.id,
            row.display_name,
            row.target_usd,
            row.notes ?? "",
            row.active ?? true,
            row.sort_order ?? 0,
            row.created_at ?? null,
            row.target_eur ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "contributions") {
      for (const row of rows) {
        await sql(
          `insert into contributions (
             id, investor_id, amount, currency, amount_usd, contributed_on, note, created_at
           ) values ($1,$2,$3,$4,$5,$6,$7,coalesce($8::timestamptz, now()))
           on conflict (id) do nothing`,
          [
            row.id,
            row.investor_id,
            row.amount,
            row.currency,
            row.amount_usd,
            row.contributed_on,
            row.note ?? "",
            row.created_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "transactions") {
      for (const row of rows) {
        await sql(
          `insert into transactions (
             id, amount, currency, fx_rate, amount_usd, category, description,
             funding, direction, status, paid_by_name, transaction_date,
             created_by, approved_by, approved_at, created_at,
             receipt_name, receipt_mime, claim_id,
             reimbursed_at, reimbursed_by, corrected_by, corrected_at
           ) values (
             $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::timestamptz,
             coalesce($16::timestamptz, now()), coalesce($17,''), coalesce($18,''),
             $19, $20::timestamptz, $21, $22, $23::timestamptz
           )
           on conflict (id) do nothing`,
          [
            row.id,
            row.amount,
            row.currency,
            row.fx_rate,
            row.amount_usd,
            row.category,
            row.description ?? "",
            row.funding,
            row.direction,
            row.status,
            row.paid_by_name ?? "",
            row.transaction_date,
            row.created_by ?? null,
            row.approved_by ?? null,
            row.approved_at ?? null,
            row.created_at ?? null,
            row.receipt_name ?? "",
            row.receipt_mime ?? "",
            row.claim_id ?? null,
            row.reimbursed_at ?? null,
            row.reimbursed_by ?? null,
            row.corrected_by ?? null,
            row.corrected_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "budget_items") {
      for (const row of rows) {
        await sql(
          `insert into budget_items (id, year, label, planned_usd, sort_order)
           values ($1,$2,$3,$4,coalesce($5::int,0))
           on conflict (id) do nothing`,
          [
            row.id,
            row.year,
            row.label,
            row.planned_usd,
            row.sort_order ?? 0,
          ],
        );
      }
      continue;
    }

    if (name === "meetings") {
      for (const row of rows) {
        await sql(
          `insert into meetings (
             id, meeting_date, title, attendees, body, created_by, created_at, updated_at
           ) values (
             $1,$2,$3,$4,$5,$6,
             coalesce($7::timestamptz, now()),
             coalesce($8::timestamptz, now())
           )
           on conflict (id) do nothing`,
          [
            row.id,
            row.meeting_date,
            row.title,
            row.attendees ?? "",
            row.body ?? "",
            row.created_by ?? null,
            row.created_at ?? null,
            row.updated_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "action_items") {
      for (const row of rows) {
        await sql(
          `insert into action_items (
             id, meeting_id, title, owner, due_date, done, created_at
           ) values ($1,$2,$3,$4,$5,coalesce($6::boolean,false),
                     coalesce($7::timestamptz, now()))
           on conflict (id) do nothing`,
          [
            row.id,
            row.meeting_id,
            row.title,
            row.owner ?? "",
            row.due_date ?? null,
            row.done ?? false,
            row.created_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "community_dues") {
      for (const row of rows) {
        await sql(
          `insert into community_dues (
             id, investor_id, year, amount_usd, amount_eur, paid_on, period_label, note, created_by, created_at
           ) values ($1,$2,$3,$4,$5,$6,coalesce($7,'jaar'),coalesce($8,''),$9,
                     coalesce($10::timestamptz, now()))
           on conflict (id) do nothing`,
          [
            row.id,
            row.investor_id,
            row.year,
            row.amount_usd,
            row.amount_eur ?? null,
            row.paid_on,
            row.period_label ?? "jaar",
            row.note ?? "",
            row.created_by ?? null,
            row.created_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "password_reset_requests") {
      for (const row of rows) {
        await sql(
          `insert into password_reset_requests (
             id, user_id, email, status, note, reviewed_by, reviewed_at, created_at
           ) values ($1,$2,$3,$4,coalesce($5,''),$6,$7::timestamptz,
                     coalesce($8::timestamptz, now()))
           on conflict (id) do nothing`,
          [
            row.id,
            row.user_id,
            row.email,
            row.status,
            row.note ?? "",
            row.reviewed_by ?? null,
            row.reviewed_at ?? null,
            row.created_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "login_throttle") {
      for (const row of rows) {
        await sql(
          `insert into login_throttle (
             scope, fail_count, window_started_at, locked_at, updated_at
           ) values ($1, coalesce($2::int,0),
                     coalesce($3::timestamptz, now()),
                     $4::timestamptz,
                     coalesce($5::timestamptz, now()))
           on conflict (scope) do update set
             fail_count = excluded.fail_count,
             window_started_at = excluded.window_started_at,
             locked_at = excluded.locked_at,
             updated_at = excluded.updated_at`,
          [
            row.scope,
            row.fail_count ?? 0,
            row.window_started_at ?? null,
            row.locked_at ?? null,
            row.updated_at ?? null,
          ],
        );
      }
      continue;
    }

    if (name === "transaction_receipts") {
      for (const row of rows) {
        const b64 =
          typeof row.data_base64 === "string"
            ? row.data_base64
            : typeof row.data === "string"
              ? row.data
              : "";
        if (!b64) continue;
        const buf = Buffer.from(b64, "base64");
        await sql(
          `insert into transaction_receipts (
             transaction_id, filename, mime_type, data, size_bytes, created_at
           ) values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()))
           on conflict (transaction_id) do nothing`,
          [
            row.transaction_id,
            row.filename,
            row.mime_type,
            buf,
            row.size_bytes ?? buf.length,
            row.created_at ?? null,
          ],
        );
      }
    }
  }

  await sql(
    `insert into settings (key, value) values ('data_import_version', $1)
     on conflict (key) do update set value = excluded.value`,
    [`migrated_v${DATA_DUMP_VERSION}_${new Date().toISOString()}`],
  );

  return { counts };
}
