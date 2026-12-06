type Bucket = { count: number; resetAt: number };

const globalForLimit = globalThis as unknown as {
  __chilimateLoginLimit?: Map<string, Bucket>;
};

function store() {
  globalForLimit.__chilimateLoginLimit ??= new Map();
  return globalForLimit.__chilimateLoginLimit;
}

/** Simple in-memory limit: max attempts per key per window. */
export function consumeRateLimit(
  key: string,
  max = 8,
  windowMs = 15 * 60 * 1000,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const map = store();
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
