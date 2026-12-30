import { num } from "@/lib/format";
import type { BudgetBooking, BudgetBookingGroup } from "@/lib/budget-pots";

export const MONTHLY_INVESTOR_EUR = 200;

const MONTH_LABELS = [
  "jan",
  "feb",
  "mrt",
  "apr",
  "mei",
  "jun",
  "jul",
  "aug",
  "sep",
  "okt",
  "nov",
  "dec",
];

export function monthLabels() {
  return MONTH_LABELS;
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
