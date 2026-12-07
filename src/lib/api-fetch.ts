/** Same-origin API helper: CSRF marker; browsers cannot forge cross-site. */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("X-Chilimate-CSRF", "1");
  const method = (init?.method ?? "GET").toUpperCase();
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (isFormData) {
      // Let the browser set multipart boundary.
      headers.delete("Content-Type");
    } else if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
  }
  return fetch(input, { ...init, headers, credentials: "same-origin" });
}

/** Parse JSON without throwing on empty or HTML bodies (common on 201/proxied hosts). */
export function parseApiJson<T = { error?: string }>(
  text: string,
  status?: number,
): T {
  if (!text.trim()) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    const hint =
      status === 413 || status === 502 || status === 504
        ? "Bestand mogelijk te groot of time-out — probeer een kleinere foto/PDF."
        : status && status >= 400
          ? `Serverfout (${status}).`
          : "Onverwacht antwoord van de server.";
    return { error: hint } as T;
  }
}

export async function readApiJson<T = { error?: string }>(
  res: Response,
): Promise<T> {
  return parseApiJson<T>(await res.text(), res.status);
}

export type ApiResult<T> = {
  ok: boolean;
  status: number;
  data: T;
  networkError: boolean;
};

/**
 * Fetch + parse that never throws for HTTP/JSON issues.
 * `networkError` is only true when the request itself failed to complete.
 */
export async function apiRequest<T = { error?: string }>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  try {
    const res = await apiFetch(input, init);
    let text = "";
    try {
      text = await res.text();
    } catch {
      return {
        ok: res.ok,
        status: res.status,
        data: {} as T,
        networkError: false,
      };
    }
    return {
      ok: res.ok,
      status: res.status,
      data: parseApiJson<T>(text, res.status),
      networkError: false,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: { error: "Netwerkfout — controleer je verbinding." } as T,
      networkError: true,
    };
  }
}
