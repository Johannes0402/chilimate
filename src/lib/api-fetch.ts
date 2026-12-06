/** Same-origin API helper: JSON body + CSRF marker; browsers cannot forge cross-site. */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("X-Chilimate-CSRF", "1");
  const method = (init?.method ?? "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }
  return fetch(input, { ...init, headers, credentials: "same-origin" });
}

/** Parse JSON without throwing on empty or HTML bodies (common on 201/proxied hosts). */
export function parseApiJson<T = { error?: string }>(text: string): T {
  if (!text.trim()) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return { error: "Onverwacht antwoord van de server." } as T;
  }
}

export async function readApiJson<T = { error?: string }>(res: Response): Promise<T> {
  return parseApiJson<T>(await res.text());
}
