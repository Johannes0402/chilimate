export type AppCurrency = "USD" | "EUR" | "NIO";

export const APP_CURRENCIES: AppCurrency[] = ["EUR", "USD", "NIO"];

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

/** Eurobedrag omgerekend naar dollar met de meegegeven koers, alleen ter referentie. */
export function eurToUsd(amountEur: number | string, rates: FxRates) {
  return toUsd(num(amountEur), "EUR", rates);
}

/** Dollarbedrag omgerekend naar euro met de meegegeven koers. */
export function usdToEur(amountUsd: number | string, rates: FxRates) {
  const usd = num(amountUsd);
  if (!(rates.eurUsd > 0)) return null;
  return usd / rates.eurUsd;
}

/** Euro eerst, dollar erachter als live omrekening. */
export function euroThenUsd(amountEur: number | string, rates: FxRates) {
  const eur = num(amountEur);
  return `${money(eur, "EUR")} (≈ ${money(eurToUsd(eur, rates))})`;
}

/** Een opgeslagen dollarbedrag, eerst in euro en daarna in dollar. */
export function usdAsEuroThenUsd(amountUsd: number | string, rates: FxRates) {
  const usd = num(amountUsd);
  const eur = usdToEur(usd, rates);
  if (eur == null) return money(usd);
  return `${money(eur, "EUR")} (≈ ${money(usd)})`;
}

export function euroRangeThenUsd(
  minEur: number,
  maxEur: number,
  rates: FxRates,
) {
  if (minEur === maxEur) return euroThenUsd(minEur, rates);
  return `${money(minEur, "EUR")} – ${money(maxEur, "EUR")} (≈ ${money(eurToUsd(minEur, rates))} – ${money(eurToUsd(maxEur, rates))})`;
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

export const AMSTERDAM_TIME_ZONE = "Europe/Amsterdam";

/** Absolute date+time for admin activity views. */
export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "Nog niet gezien";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function amsterdamParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: AMSTERDAM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

/** Interpret a datetime-local value as Amsterdam wall time and return UTC ISO. */
export function amsterdamLocalToIso(local: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local.trim());
  if (!match) return null;
  const wanted = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  let utc = wanted;
  for (let i = 0; i < 4; i++) {
    const shown = amsterdamParts(new Date(utc));
    const shownUtc = Date.UTC(
      shown.year,
      shown.month - 1,
      shown.day,
      shown.hour,
      shown.minute,
    );
    utc += wanted - shownUtc;
  }
  const check = amsterdamParts(new Date(utc));
  if (
    check.year !== Number(match[1]) ||
    check.month !== Number(match[2]) ||
    check.day !== Number(match[3]) ||
    check.hour !== Number(match[4]) ||
    check.minute !== Number(match[5])
  ) {
    return null;
  }
  return new Date(utc).toISOString();
}

/** Vote deadlines and ballot times, always in Amsterdam time. */
export function formatAmsterdamDateTime(
  value: string | Date | null | undefined,
) {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("nl-NL", {
    timeZone: AMSTERDAM_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatAmsterdamDeadline(
  value: string | Date | null | undefined,
) {
  const stamp = formatAmsterdamDateTime(value);
  if (stamp === "—") return stamp;
  return `${stamp} (Amsterdamse tijd)`;
}

/** Short relative label (admin-only engagement cue). */
export function formatLastSeen(value: string | Date | null | undefined) {
  if (!value) return "Nog niet gezien";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Zojuist";
  if (mins < 60) return `${mins} min geleden`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} uur geleden`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days} dag${days === 1 ? "" : "en"} geleden`;
  return formatDateTime(d);
}

export function categoryLabel(category: string) {
  return category === "Land" ? "Aanschaf land/grond" : category;
}

export const CATEGORIES = [
  "Land",
  "Bouw",
  "Water",
  "Rancho",
  "Arbeid",
  "Gereedschap",
  "Onderhoud terrein",
  "Admin / juridisch",
  "Reis / onkosten",
  "Elektriciteit",
  "Donaties",
  "Inleg",
  "Lening",
  "Jaarbijdrage",
  "Afbetaling openstaande community-gelden",
  "Correctie",
  "Overig",
] as const;
