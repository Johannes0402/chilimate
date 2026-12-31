import { num } from "@/lib/format";
import type { BudgetBooking, BudgetBookingGroup } from "@/lib/budget-pots";

export const MONTHLY_INVESTOR_EUR = 200;

/** Contribution months shown in Betalingen: December 2026 through December 2027. */
export const CONTRIBUTION_MONTHS = [
  { key: "2026-12", label: "dec ’26" },
  { key: "2027-01", label: "jan" },
  { key: "2027-02", label: "feb" },
  { key: "2027-03", label: "mrt" },
  { key: "2027-04", label: "apr" },
  { key: "2027-05", label: "mei" },
  { key: "2027-06", label: "jun" },
  { key: "2027-07", label: "jul" },
  { key: "2027-08", label: "aug" },
  { key: "2027-09", label: "sep" },
  { key: "2027-10", label: "okt" },
  { key: "2027-11", label: "nov" },
  { key: "2027-12", label: "dec ’27" },
] as const;

export type ContributionMonthKey = (typeof CONTRIBUTION_MONTHS)[number]["key"];

const CONTRIBUTION_MONTH_KEYS = new Set<string>(CONTRIBUTION_MONTHS.map((month) => month.key));

export function isContributionMonth(value: string): value is ContributionMonthKey {
  return CONTRIBUTION_MONTH_KEYS.has(value);
}

/** Month a deposit counts for when the booker does not pick one. */
export function defaultContributionMonth(today: string): ContributionMonthKey {
  const key = today.slice(0, 7);
  if (key < "2026-12") return "2026-12";
  if (key > "2027-12") return "2027-12";
  return key as ContributionMonthKey;
}

export function contributionMonthFromDate(date: string): ContributionMonthKey {
  return defaultContributionMonth(date);
}

/** How many contribution months have started, Amsterdam date as YYYY-MM-DD. */
export function contributionMonthsDue(today: string) {
  const key = today.slice(0, 7);
  if (key < "2026-12") return 0;
  return CONTRIBUTION_MONTHS.filter((month) => month.key <= key).length;
}

export function contributionMonthLabel(key: string) {
  return CONTRIBUTION_MONTHS.find((month) => month.key === key)?.label ?? key;
}

/**
 * Put each approved deposit on the month chosen at booking.
 * Anything above € 200 carries forward to the next months.
 */
export function coverContributionMonths(
  payments: Array<{ month: string; amount: number }>,
) {
  const covered = CONTRIBUTION_MONTHS.map(() => 0);
  const indexByKey = new Map<string, number>(
    CONTRIBUTION_MONTHS.map((month, index) => [month.key, index]),
  );
  const ordered = [...payments].sort((a, b) => a.month.localeCompare(b.month));
  for (const payment of ordered) {
    const start = indexByKey.get(payment.month);
    if (start == null || !(payment.amount > 0)) continue;
    let left = payment.amount;
    for (let index = start; index < covered.length && left > 0.009; index++) {
      const room = Math.max(0, MONTHLY_INVESTOR_EUR - covered[index]);
      const take = Math.min(room, left);
      covered[index] += take;
      left -= take;
    }
    if (left > 0.009) covered[covered.length - 1] += left;
  }
  return covered;
}

/** Split an investor amount over the pots by the monthly shares, exact to the cent. */
export function splitAcrossPots(
  amountEur: number,
  pots: Array<{ id: string; monthly_eur: string | number; sort_order: number }>,
) {
  const cents = Math.round(amountEur * 100);
  const ordered = [...pots].sort((a, b) => a.sort_order - b.sort_order);
  const weights = ordered.map((pot) => Math.max(0, Math.round(num(pot.monthly_eur) * 100)));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (cents <= 0 || totalWeight <= 0) {
    return ordered.map((pot) => ({ pot_id: pot.id, amount_eur: 0 }));
  }
  const raw = weights.map((weight) => (cents * weight) / totalWeight);
  const floors = raw.map((value) => Math.floor(value + 1e-9));
  const left = cents - floors.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({
      index,
      frac: value - floors[index],
      weight: weights[index],
    }))
    .sort((a, b) => b.frac - a.frac || b.weight - a.weight || a.index - b.index);
  const shares = [...floors];
  for (let i = 0; i < left; i++) shares[order[i].index] += 1;
  return ordered.map((pot, index) => ({
    pot_id: pot.id,
    amount_eur: shares[index] / 100,
  }));
}

export function groupBudgetBookings(bookings: BudgetBooking[]): BudgetBookingGroup[] {
  const groups = new Map<string, BudgetBookingGroup>();
  for (const booking of bookings) {
    const key = booking.group_id || booking.id;
    const existing = groups.get(key);
    const line = { pot_label: booking.pot_label, amount_eur: num(booking.amount_eur) };
    if (!existing) {
      groups.set(key, {
        id: booking.id,
        direction: booking.direction,
        amount_eur: num(booking.amount_eur),
        description: booking.description,
        booking_date: booking.booking_date,
        contribution_month: booking.contribution_month,
        status: booking.status,
        created_by: booking.created_by,
        created_by_name: booking.created_by_name,
        investor_name: booking.investor_name,
        lines: [line],
      });
      continue;
    }
    existing.amount_eur += num(booking.amount_eur);
    existing.lines.push(line);
  }
  return [...groups.values()];
}
