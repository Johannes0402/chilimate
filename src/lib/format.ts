export type AppCurrency = "USD" | "EUR" | "NIO";

export const APP_CURRENCIES: AppCurrency[] = ["USD", "EUR", "NIO"];

export function parseCurrency(value: unknown): AppCurrency {
  if (value === "EUR" || value === "NIO" || value === "USD") return value;
  return "USD";
}

export function currencyLabel(currency: AppCurrency) {
  if (currency === "NIO") return "NIO (Córdoba)";
  if (currency === "EUR") return "EUR";
  return "USD";
}

export function money(value: number | string, currency: AppCurrency = "USD") {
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

export type FxRates = {
  /** USD per 1 EUR */
  eurUsd: number;
  /** Córdobas (NIO) per 1 USD */
  nioPerUsd: number;
  /** live = fetched from market feed; fallback = last saved settings */
  source?: "live" | "fallback";
  /** When the live feed last updated (UTC string), if known */
  asOf?: string;
};

/** Multiplier that turns 1 unit of `currency` into USD (stored on transaction.fx_rate). */
export function usdMultiplier(currency: AppCurrency, rates: FxRates) {
  if (currency === "EUR") return rates.eurUsd;
  if (currency === "NIO") {
    return rates.nioPerUsd > 0 ? 1 / rates.nioPerUsd : 0;
  }
  return 1;
}

export function toUsd(amount: number, currency: AppCurrency, rates: FxRates) {
  if (currency === "USD") return amount;
  return amount * usdMultiplier(currency, rates);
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
