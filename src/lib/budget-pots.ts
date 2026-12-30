import { MONTHLY_INVESTOR_EUR } from "@/lib/budget-split";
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
  group_id: string | null;
  investor_id: string | null;
  investor_name: string | null;
  source: string;
};

export type BudgetBookingGroup = {
  id: string;
  direction: "bij" | "af";
  amount_eur: number;
  description: string;
  booking_date: string;
  status: "pending" | "approved" | "rejected";
  created_by: string | null;
  created_by_name: string | null;
  investor_name: string | null;
  lines: Array<{ pot_label: string; amount_eur: number }>;
};

export type InvestorPayStatus = {
  investor_id: string;
  display_name: string;
  paid_eur: number;
  pending_eur: number;
  expected_eur: number;
  months_paid: number;
  months_due: number;
  status: "op_tijd" | "achter" | "vooruit" | "nog_niet";
};

export const BUDGET_YEAR = 2027;
export const EXPECTED_INCOME_EUR = 14400;
export const MONTHLY_INCOME_EUR = 1200;
export const EXPECTED_COST_EUR = 12810;

export { MONTHLY_INVESTOR_EUR, groupBudgetBookings, monthLabels, splitAcrossPots } from "@/lib/budget-split";

export function amsterdamToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Months of the budget year that have already started, Amsterdam time. */
export function monthsDueInYear(year: number, today = amsterdamToday()) {
  const [y, m] = today.split("-").map(Number);
  if (y < year) return 0;
  if (y > year) return 12;
  return m;
}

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
            b.created_at, b.group_id, b.investor_id, inv.display_name as investor_name,
            coalesce(b.source, 'pot') as source
     from budget_bookings b
     join budget_pots p on p.id = b.pot_id
     left join users maker on maker.id = b.created_by
     left join users approver on approver.id = b.approved_by
     left join investors inv on inv.id = b.investor_id
     where p.year = $1
     order by b.created_at desc, p.sort_order`,
    [year],
  );
}

export async function listInvestorPayStatus(
  year = BUDGET_YEAR,
): Promise<InvestorPayStatus[]> {
  const monthsDue = monthsDueInYear(year);
  const investors = await sql<{ id: string; display_name: string }>(
    `select id, display_name from investors
     where active = true
       and lower(display_name) not like '%nieuwe mensen%'
       and lower(display_name) not like '%open plek%'
     order by sort_order, display_name`,
  );
  const paid = await sql<{
    investor_id: string;
    status: string;
    total: string;
  }>(
    `select b.investor_id, b.status, coalesce(sum(b.amount_eur), 0)::text as total
     from budget_bookings b
     join budget_pots p on p.id = b.pot_id
     where b.investor_id is not null
       and b.direction = 'bij'
       and b.status in ('approved', 'pending')
       and p.year = $1
     group by b.investor_id, b.status`,
    [year],
  );
  const approved = new Map<string, number>();
  const pending = new Map<string, number>();
  for (const row of paid) {
    const map = row.status === "approved" ? approved : pending;
    map.set(row.investor_id, (map.get(row.investor_id) ?? 0) + num(row.total));
  }
  const expected = monthsDue * MONTHLY_INVESTOR_EUR;
  return investors.map((investor) => {
    const paidEur = approved.get(investor.id) ?? 0;
    const monthsPaid = MONTHLY_INVESTOR_EUR > 0 ? paidEur / MONTHLY_INVESTOR_EUR : 0;
    let status: InvestorPayStatus["status"] = "nog_niet";
    if (monthsDue === 0) status = paidEur > 0 ? "vooruit" : "nog_niet";
    else if (paidEur + 0.009 >= expected && paidEur > expected + 0.009) status = "vooruit";
    else if (paidEur + 0.009 >= expected) status = "op_tijd";
    else status = "achter";
    return {
      investor_id: investor.id,
      display_name: investor.display_name,
      paid_eur: paidEur,
      pending_eur: pending.get(investor.id) ?? 0,
      expected_eur: expected,
      months_paid: monthsPaid,
      months_due: monthsDue,
      status,
    };
  });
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
