import { sql } from "./db";
import { ensureSeeded } from "./seed";
import type {
  ActionItem,
  AppUser,
  BudgetItem,
  CommunityDuePayment,
  Contribution,
  DueStatus,
  Investor,
  LedgerTransaction,
  Meeting,
} from "./types";

export async function readyDb() {
  await ensureSeeded();
}

export async function getFxRates(options?: { fresh?: boolean }) {
  await readyDb();
  const { resolveFxRates } = await import("./fx");
  return resolveFxRates(options);
}

/** @deprecated Prefer getFxRates — kept for older EUR-only call sites. */
export async function getFxRate() {
  return (await getFxRates()).eurUsd;
}

export async function getCommunityName() {
  await readyDb();
  const rows = await sql<{ value: string }>(
    "select value from settings where key = 'community_name' limit 1",
  );
  return rows[0]?.value ?? "Chilamate";
}

export async function getSetting(key: string) {
  await readyDb();
  const rows = await sql<{ value: string }>(
    "select value from settings where key = $1 limit 1",
    [key],
  );
  return rows[0]?.value ?? null;
}

export async function listInvestors(options?: { includeInactive?: boolean }) {
  await readyDb();
  const includeInactive = options?.includeInactive === true;
  return sql<Investor & { contributed_usd: string }>(
    `select i.*, coalesce(sum(c.amount_usd), 0)::text as contributed_usd
     from investors i
     left join contributions c on c.investor_id = i.id
     where ($1::boolean or i.active = true)
     group by i.id
     order by i.active desc, i.sort_order, i.display_name`,
    [includeInactive],
  );
}

export async function listContributions(investorId?: string) {
  await readyDb();
  if (investorId) {
    return sql<Contribution>(
      `select * from contributions where investor_id = $1 order by contributed_on, created_at`,
      [investorId],
    );
  }
  return sql<Contribution>(
    `select * from contributions order by contributed_on, created_at`,
  );
}

export async function listTransactions(status?: string) {
  await readyDb();
  const select = `
    select t.id, t.amount, t.currency, t.fx_rate, t.amount_usd, t.category,
           t.description, t.funding, t.direction, t.status, t.paid_by_name,
           t.transaction_date, t.created_by, t.approved_by, t.approved_at,
           t.created_at, t.receipt_name, t.receipt_mime,
           approver.name as approved_by_name,
           exists(
             select 1 from transaction_receipts r where r.transaction_id = t.id
           ) as has_receipt
    from transactions t
    left join users approver on approver.id = t.approved_by`;
  if (status) {
    return sql<LedgerTransaction>(
      `${select}
       where t.status = $1
       order by t.transaction_date desc, t.created_at desc`,
      [status],
    );
  }
  return sql<LedgerTransaction>(
    `${select}
     order by t.transaction_date desc, t.created_at desc`,
  );
}

export async function dashboardStats() {
  await readyDb();
  const [contrib] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total from contributions`,
  );
  const [cashIn] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'in' and funding = 'kas'`,
  );
  const [cashOut] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'uit' and funding = 'kas'`,
  );
  const [allOut] = await sql<{ total: string }>(
    `select coalesce(sum(amount_usd), 0)::text as total
     from transactions where status = 'approved' and direction = 'uit'`,
  );
  const [pending] = await sql<{ count: string }>(
    `select count(*)::text as count from transactions where status = 'pending'`,
  );
  const investors = await listInvestors();
  const openInleg = investors.reduce((sum, inv) => {
    const gap = Number(inv.target_usd) - Number(inv.contributed_usd);
    return sum + (gap > 0 ? gap : 0);
  }, 0);

  const kas =
    Number(cashIn?.total ?? 0) - Number(cashOut?.total ?? 0);

  return {
    totalContributed: Number(contrib?.total ?? 0),
    totalSpent: Number(allOut?.total ?? 0),
    kasBalance: kas,
    pendingCount: Number(pending?.count ?? 0),
    openInleg,
    investorCount: investors.length,
  };
}

export async function listBudgetItems(year?: number) {
  await readyDb();
  if (year) {
    return sql<BudgetItem>(
      `select * from budget_items where year = $1 order by sort_order, label`,
      [year],
    );
  }
  return sql<BudgetItem>(
    `select * from budget_items order by year, sort_order, label`,
  );
}

export async function listMeetings() {
  await readyDb();
  return sql<Meeting>(
    `select * from meetings order by meeting_date desc, created_at desc`,
  );
}

export async function getMeeting(id: string) {
  await readyDb();
  const meetings = await sql<Meeting>(
    `select * from meetings where id = $1 limit 1`,
    [id],
  );
  const actions = await sql<ActionItem>(
    `select * from action_items where meeting_id = $1 order by done, due_date nulls last, created_at`,
    [id],
  );
  return { meeting: meetings[0] ?? null, actions };
}

export async function listUsers() {
  await readyDb();
  return sql<AppUser>(
    `select id, email, name, role, active, failed_login_count, locked_at, created_at
     from users
     order by created_at`,
  );
}

export async function listPendingPasswordResets() {
  await readyDb();
  return sql<
    import("./types").PasswordResetRequest & { name: string }
  >(
    `select r.id, r.user_id, r.email, r.status, r.note, r.reviewed_by,
            r.reviewed_at, r.created_at, u.name
     from password_reset_requests r
     join users u on u.id = r.user_id
     where r.status = 'pending'
     order by r.created_at`,
  );
}

export async function spendingByCategory() {
  await readyDb();
  return sql<{ category: string; total: string }>(
    `select category, coalesce(sum(amount_usd), 0)::text as total
     from transactions
     where status = 'approved' and direction = 'uit'
     group by category
     order by sum(amount_usd) desc`,
  );
}

export async function getCommunityDueSettings() {
  await readyDb();
  const rows = await sql<{ key: string; value: string }>(
    `select key, value from settings
     where key in ('annual_community_due_usd', 'community_dues_start_year')`,
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    annualDueUsd: Number(map.annual_community_due_usd ?? 2500),
    startYear: Number(map.community_dues_start_year ?? 2027),
  };
}

export async function listCommunityDues(year: number) {
  await readyDb();
  return sql<CommunityDuePayment>(
    `select * from community_dues where year = $1 order by paid_on, created_at`,
    [year],
  );
}

export async function communityDueStatus(year: number): Promise<DueStatus[]> {
  const { annualDueUsd, startYear } = await getCommunityDueSettings();
  if (year < startYear) return [];

  const investors = await listInvestors();
  const payments = await listCommunityDues(year);
  const monthly = annualDueUsd / 12;

  return investors
    .filter((inv) => !inv.display_name.toLowerCase().includes("open plek"))
    .map((inv) => {
      const paid = payments
        .filter((p) => p.investor_id === inv.id)
        .reduce((sum, p) => sum + Number(p.amount_usd), 0);
      const remaining = Math.max(0, annualDueUsd - paid);
      const monthsCovered = monthly > 0 ? Math.min(12, paid / monthly) : 0;
      let status: DueStatus["status"] = "due";
      if (remaining <= 0.009) status = "betaald";
      else if (paid > 0) status = "deels";
      return {
        investor_id: inv.id,
        display_name: inv.display_name,
        year,
        annual_due: annualDueUsd,
        monthly_due: monthly,
        paid_usd: paid,
        remaining_usd: remaining,
        months_covered: monthsCovered,
        status,
      };
    });
}
