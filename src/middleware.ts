import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "chilimate_session";
/** Known production origins (Vercel custom domains). */
const PRODUCTION_ORIGINS = [
  "https://chilimate.com",
  "https://www.chilimate.com",
] as const;

function normalizeSecret(raw: string) {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

async function secretKey(): Promise<Uint8Array | null> {
  const raw = normalizeSecret(process.env.AUTH_SECRET ?? "");
  if (!raw) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`chilimate-auth-v1:${raw}`),
  );
  return new Uint8Array(digest);
}

function canonicalOrigin(raw: string) {
  const url = new URL(raw);
  const host = url.hostname === "127.0.0.1" ? "localhost" : url.hostname;
  const port = url.port ? `:${url.port}` : "";
  return `${url.protocol}//${host}${port}`;
}

function requestProto(request: NextRequest) {
  const forwarded = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  if (forwarded) return forwarded;
  return request.nextUrl.protocol.replace(":", "") || "https";
}

function isExactAppHost(hostname: string) {
  const host = hostname.replace(/^127\.0\.0\.1$/, "localhost").toLowerCase();
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "chilimate.com" ||
    host === "www.chilimate.com"
  );
}

function allowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>();
  try {
    allowed.add(canonicalOrigin(request.nextUrl.origin));
  } catch {
    // ignore
  }
  for (const origin of PRODUCTION_ORIGINS) {
    allowed.add(origin);
  }
  const fromEnv = (process.env.APP_ORIGIN ?? "").trim();
  if (fromEnv) {
    try {
      allowed.add(canonicalOrigin(fromEnv));
    } catch {
      // ignore
    }
  }
  const proto = requestProto(request);
  for (const header of ["x-forwarded-host", "host"]) {
    const value = request.headers.get(header)?.split(",")[0]?.trim();
    if (!value) continue;
    try {
      const candidate = canonicalOrigin(`${proto}://${value}`);
      if (isExactAppHost(new URL(candidate).hostname)) {
        allowed.add(candidate);
      }
    } catch {
      // ignore
    }
  }
  return allowed;
}

function originAllowed(request: NextRequest, raw: string) {
  try {
    return allowedOrigins(request).has(canonicalOrigin(raw));
  } catch {
    return false;
  }
}

function isAllowedMutationContentType(request: NextRequest) {
  const ct = (request.headers.get("content-type") ?? "").toLowerCase();
  return (
    ct.startsWith("application/json") || ct.startsWith("multipart/form-data")
  );
}

/**
 * CSRF: mutations must be JSON/multipart and come from this app's exact origin.
 * Sec-Fetch-Site: allow same-origin or none; refuse any other value when present.
 */
function sameOriginMutation(request: NextRequest) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return true;
  }

  if (!isAllowedMutationContentType(request)) return false;

  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");

  // Allow same-origin and none (non-browser / opaque). Other sites refused.
  // SameSite=lax already blocks cross-site cookie POSTs from evil pages.
  if (site === "same-origin" || site === "none") {
    if (origin && origin !== "null") return originAllowed(request, origin);
    return true;
  }
  if (site != null && site !== "") {
    return false;
  }
  if (!origin || origin === "null") return false;
  return originAllowed(request, origin);
}

function buildCsp(nonce: string) {
  // Next.js reads this nonce from the request CSP header and stamps it on scripts.
  // 'strict-dynamic' makes browsers ignore 'self', so scripts without that nonce are blocked.
  const devEval = process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`,
    "connect-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
  ].join("; ");
}

function clearSessionCookie(response: NextResponse) {
  response.cookies.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set("chilimate_vault", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

function withSecurityHeaders(response: NextResponse, nonce: string) {
  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Referrer-Policy",
    "strict-origin-when-cross-origin",
  );
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), display-capture=(), geolocation=()",
  );
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Next.js only applies the nonce when it can read the CSP from the incoming request.
  requestHeaders.set("Content-Security-Policy", csp);

  const isCron = pathname.startsWith("/api/cron/");
  const isPublic =
    pathname === "/login" ||
    pathname === "/setup" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/health") ||
    isCron ||
    pathname.startsWith("/_next") ||
    pathname === "/hero-ometepe.jpg" ||
    pathname === "/favicon.ico";

  // Cron uses Bearer CRON_SECRET (no browser Origin); skip CSRF for that path.
  if (
    pathname.startsWith("/api/") &&
    !isCron &&
    !sameOriginMutation(request)
  ) {
    return NextResponse.json(
      { error: "Ongeldige herkomst van het verzoek." },
      { status: 403 },
    );
  }

  const key = await secretKey();
  const token = request.cookies.get(COOKIE)?.value;
  let valid = false;
  let tokenBroken = false;
  if (token && key) {
    try {
      await jwtVerify(token, key);
      valid = true;
    } catch {
      valid = false;
      tokenBroken = true;
    }
  } else if (token && !key) {
    // AUTH_SECRET missing/misconfigured — cookie cannot be trusted.
    tokenBroken = true;
  }

  // Never bounce /login ↔ / here based on JWT alone. A cryptographically valid
  // cookie can still be a dead session (epoch bump, inactive user, DB blip).
  // The login page redirects home only after a full getSessionUser() check.
  // App layouts clear the cookie when that check fails, which breaks the loop.

  if (!isPublic && !valid) {
    if (pathname.startsWith("/api/")) {
      const response = NextResponse.json(
        { error: "Niet ingelogd." },
        { status: 401 },
      );
      if (tokenBroken || token) clearSessionCookie(response);
      return response;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname === "/online-overleg" || pathname.startsWith("/online-overleg/")) {
      url.searchParams.set("next", pathname);
    }
    const response = withSecurityHeaders(NextResponse.redirect(url), nonce);
    if (tokenBroken || token) clearSessionCookie(response);
    return response;
  }

  if ((pathname === "/login" || pathname === "/setup") && tokenBroken) {
    const response = withSecurityHeaders(
      NextResponse.next({ request: { headers: requestHeaders } }),
      nonce,
    );
    clearSessionCookie(response);
    return response;
  }

  return withSecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    nonce,
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
