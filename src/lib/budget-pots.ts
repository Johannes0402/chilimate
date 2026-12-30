import { sql } from "@/lib/db";
import { num } from "@/lib/format";

export type BudgetPot = {
  id: string;
  year: number;
  label: string;
  expected_eur: string;
  expected_note: string;
  monthly_eur: string;
  share_pct: string;
  sort_order: number;
  balance_eur: number;
};

export type BudgetBooking = {
  id: string;
  pot_id: string;
  pot_label: string;
  direction: "bij" | "af";
  amount_eur: string;
  description: string;
  booking_date: string;
  status: "pending" | "approved" | "rejected";
  created_by: string | null;
  created_by_name: string | null;
  approved_by_name: string | null;
  created_at: string;
};

export const BUDGET_YEAR = 2027;
export const EXPECTED_INCOME_EUR = 14400;
export const MONTHLY_INCOME_EUR = 1200;
export const EXPECTED_COST_EUR = 12810;

/** Local PGlite has no production user ids; any local admin may book so the page can be tried. */
export async function ensureLocalFinanceAdmins() {
  if (process.env.DATABASE_URL?.trim()) return;
  await sql("update users set finance_admin = true where role = 'admin'");
}

export async function isFinanceAdmin(userId: string) {
  const rows = await sql<{ finance_admin: boolean }>(
    "select finance_admin from users where id = $1 limit 1",
    [userId],
  );
  return Boolean(rows[0]?.finance_admin);
}

export async function listBudgetPots(year = BUDGET_YEAR): Promise<BudgetPot[]> {
  const rows = await sql<{
    id: string;
    year: number;
    label: string;
    expected_eur: string;
    expected_note: string;
    monthly_eur: string;
    share_pct: string;
    sort_order: number;
    balance_eur: string;
  }>(
    `select p.id, p.year, p.label, p.expected_eur, p.expected_note, p.monthly_eur,
            p.share_pct, p.sort_order,
            coalesce(sum(
              case
                when b.status = 'approved' and b.direction = 'bij' then b.amount_eur
                when b.status = 'approved' and b.direction = 'af' then -b.amount_eur
                else 0
              end
            ), 0)::text as balance_eur
     from budget_pots p
     left join budget_bookings b on b.pot_id = p.id
     where p.year = $1
     group by p.id
     order by p.sort_order, p.label`,
    [year],
  );
  return rows.map((row) => ({ ...row, balance_eur: num(row.balance_eur) }));
}

export async function listBudgetBookings(year = BUDGET_YEAR): Promise<BudgetBooking[]> {
  return sql<BudgetBooking>(
    `select b.id, b.pot_id, p.label as pot_label, b.direction, b.amount_eur,
            b.description, b.booking_date::text, b.status, b.created_by,
            maker.name as created_by_name, approver.name as approved_by_name,
            b.created_at
     from budget_bookings b
     join budget_pots p on p.id = b.pot_id
     left join users maker on maker.id = b.created_by
     left join users approver on approver.id = b.approved_by
     where p.year = $1
     order by b.created_at desc`,
    [year],
  );
}

export async function approvedPotBalance(potId: string) {
  const rows = await sql<{ balance: string }>(
    `select coalesce(sum(
       case
         when status = 'approved' and direction = 'bij' then amount_eur
         when status = 'approved' and direction = 'af' then -amount_eur
         else 0
       end
     ), 0)::text as balance
     from budget_bookings
     where pot_id = $1`,
    [potId],
  );
  return num(rows[0]?.balance ?? 0);
}
