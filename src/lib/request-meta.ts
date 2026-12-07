/** True if the value looks like an IPv4 or IPv6 literal (not a host name). */
function looksLikeIp(value: string) {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) return true;
  if (value.includes(":") && /^[0-9a-fA-F:.]+$/.test(value)) return true;
  return false;
}

/**
 * Client IP behind a trusted reverse proxy.
 * Prefer X-Real-IP (typically overwritten by the proxy), else the *rightmost*
 * X-Forwarded-For hop (appended by the proxy — leftmost is caller-controlled).
 */
export function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real && looksLikeIp(real)) return real.slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      const candidate = parts[i]!;
      if (looksLikeIp(candidate)) return candidate.slice(0, 64);
    }
  }

  return "unknown";
}

/** Reject when Content-Length is present and over the limit. */
export function contentLengthTooLarge(
  request: Request,
  maxBytes: number,
): boolean {
  const raw = request.headers.get("content-length");
  if (!raw) return false;
  const n = Number(raw);
  return Number.isFinite(n) && n > maxBytes;
}

export class BodyTooLargeError extends Error {
  constructor() {
    super("Verzoek te groot.");
    this.name = "BodyTooLargeError";
  }
}

/**
 * Buffer the request body with a hard size cap (works for chunked encoding too).
 */
export async function readRequestBytes(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array> {
  if (contentLengthTooLarge(request, maxBytes)) {
    throw new BodyTooLargeError();
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return new Uint8Array();
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export async function readJsonLimited<T = unknown>(
  request: Request,
  maxBytes: number,
): Promise<T> {
  const bytes = await readRequestBytes(request, maxBytes);
  if (bytes.byteLength === 0) {
    throw new SyntaxError("Lege JSON-body");
  }
  const text = new TextDecoder("utf-8").decode(bytes);
  return JSON.parse(text) as T;
}

/** Rebuild a Request with a buffered body so formData()/json() stay available. */
export async function requestWithLimitedBody(
  request: Request,
  maxBytes: number,
): Promise<Request> {
  const bytes = await readRequestBytes(request, maxBytes);
  const headers = new Headers(request.headers);
  // Body is fully buffered; avoid chunked/length mismatches.
  headers.delete("transfer-encoding");
  headers.set("content-length", String(bytes.byteLength));
  let body: BodyInit | undefined;
  if (bytes.byteLength > 0) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    body = copy.buffer;
  }
  return new Request(request.url, {
    method: request.method,
    headers,
    body,
  });
}
