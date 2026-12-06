/** Same-origin API helper: sets CSRF marker browsers cannot send cross-site without CORS. */
export function apiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("X-Chilimate-CSRF", "1");
  return fetch(input, { ...init, headers, credentials: "same-origin" });
}
