type Bucket = { count: number; resetAt: number };

const globalForLimit = globalThis as unknown as {
  __chilimateLoginLimit?: Map<string, Bucket>;
};

function store() {
  globalForLimit.__chilimateLoginLimit ??= new Map();
  return globalForLimit.__chilimateLoginLimit;
}

function pruneExpired(map: Map<string, Bucket>, now: number) {
  for (const [key, bucket] of map) {
    if (bucket.resetAt <= now) map.delete(key);
  }
  // Hard cap: drop oldest half if the map still grows unbounded.
  if (map.size > 5000) {
    const keys = [...map.keys()].slice(0, Math.floor(map.size / 2));
    for (const key of keys) map.delete(key);
  }
}

/** Simple in-memory limit: max attempts per key per window. */
export function consumeRateLimit(
  key: string,
  max = 8,
  windowMs = 15 * 60 * 1000,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const map = store();
  pruneExpired(map, now);
  const current = map.get(key);
  if (!current || current.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (current.count >= max) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  map.set(key, current);
  return { ok: true };
}
