export function money(value: number | string, currency: "USD" | "EUR" = "USD") {
  const n = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(n);
}

export function num(value: number | string) {
  const n = typeof value === "string" ? Number(value) : value;
  return Number.isNaN(n) ? 0 : n;
}

export function toUsd(amount: number, currency: "USD" | "EUR", fxRate: number) {
  return currency === "USD" ? amount : amount * fxRate;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export const CATEGORIES = [
  "Land / lease",
  "Bouw / Rancho",
  "Water",
  "Arbeid",
  "Gereedschap",
  "Onderhoud terrein",
  "Admin / juridisch",
  "Reis / onkosten",
  "Elektriciteit",
  "Donaties",
  "Inleg",
  "Lening",
  "Overig",
] as const;
