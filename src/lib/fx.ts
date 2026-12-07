import { sql } from "@/lib/db";
import type { FxRates } from "@/lib/format";

const LIVE_URL = "https://open.er-api.com/v6/latest/USD";
const CACHE_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 3_000;

type Cached = {
  rates: FxRates;
  fetchedAt: number;
};

const globalFx = globalThis as unknown as {
  __chilimateFxCache?: Cached;
};

function fallbackRates(map: Record<string, string>): FxRates {
  return {
    eurUsd: Number(map.fx_eur_usd ?? 1.1),
    nioPerUsd: Number(map.fx_nio_per_usd ?? 36.6243),
    source: "fallback",
  };
}

async function readStoredRates(): Promise<Record<string, string>> {
  const rows = await sql<{ key: string; value: string }>(
    `select key, value from settings
     where key in ('fx_eur_usd', 'fx_nio_per_usd')`,
  );
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

async function persistRates(rates: FxRates) {
  await sql(
    `insert into settings (key, value) values ('fx_eur_usd', $1)
     on conflict (key) do update set value = excluded.value`,
    [String(rates.eurUsd)],
  );
  await sql(
    `insert into settings (key, value) values ('fx_nio_per_usd', $1)
     on conflict (key) do update set value = excluded.value`,
    [String(rates.nioPerUsd)],
  );
}

async function fetchLiveRates(): Promise<FxRates | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(LIVE_URL, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_utc?: string;
    };
    if (data.result !== "success" || !data.rates) return null;

    const eurPerUsd = Number(data.rates.EUR);
    const nioPerUsd = Number(data.rates.NIO);
    if (!Number.isFinite(eurPerUsd) || eurPerUsd <= 0) return null;
    if (!Number.isFinite(nioPerUsd) || nioPerUsd <= 0) return null;

    return {
      eurUsd: 1 / eurPerUsd,
      nioPerUsd,
      source: "live",
      asOf: data.time_last_update_utc ?? new Date().toISOString(),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live market rates (EUR + NIO → USD). Caches briefly; use `fresh: true`
 * when booking so the ledger captures the rate at submit time.
 * Falls back to last saved settings if the rate feed is unreachable.
 */
export async function resolveFxRates(options?: {
  fresh?: boolean;
}): Promise<FxRates> {
  const now = Date.now();
  const cached = globalFx.__chilimateFxCache;
  if (
    !options?.fresh &&
    cached &&
    now - cached.fetchedAt < CACHE_MS &&
    cached.rates.source === "live"
  ) {
    return cached.rates;
  }

  const live = await fetchLiveRates();
  if (live) {
    globalFx.__chilimateFxCache = { rates: live, fetchedAt: now };
    try {
      await persistRates(live);
    } catch {
      // Bookkeeping can continue even if settings write fails.
    }
    return live;
  }

  const stored = fallbackRates(await readStoredRates());
  globalFx.__chilimateFxCache = { rates: stored, fetchedAt: now };
  return stored;
}
