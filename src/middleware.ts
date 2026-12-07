import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "chilimate_session";
/** Known production origins — never a sibling *.apps.grok.bot wildcard. */
const PRODUCTION_ORIGINS = [
  "https://chilimate.apps.grok.bot",
  "https://chilimate.com",
  "https://www.chilimate.com",
] as const;

const MIGRATE_API_PATHS = new Set([
  "/api/admin/data-export",
  "/api/admin/data-import",
]);

function normalizeSecret(raw: string) {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function hasBootstrapMigrateSecret(request: NextRequest) {
  if (!MIGRATE_API_PATHS.has(request.nextUrl.pathname)) return false;
  const expected = normalizeSecret(process.env.SETUP_BOOTSTRAP_SECRET ?? "");
  if (!expected) return false;
  const auth = request.headers.get("authorization") ?? "";
  const bearer = /^Bearer\s+(.+)$/i.exec(auth)?.[1] ?? "";
  const provided = normalizeSecret(
    request.headers.get("x-chilimate-setup") ?? bearer,
  );
  if (!provided || provided.length !== expected.length) return false;
  // Constant-time-ish compare without node:crypto in edge middleware.
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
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
    host === "chilimate.apps.grok.bot" ||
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
 * Rejects same-site sibling hosts and classic cross-site form posts.
 * Sec-Fetch-Site: allow same-origin or none; refuse any other value when present.
 */
function sameOriginMutation(request: NextRequest) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return true;
  }

  if (!isAllowedMutationContentType(request)) return false;

  const site = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");

  if (site === "same-origin" || site === "none") {
    if (origin && origin !== "null") return originAllowed(request, origin);
    return true;
  }
  if (site != null && site !== "") {
    return false;
  }
  // Header missing: require a real Origin from this app.
  if (!origin || origin === "null") return false;
  return originAllowed(request, origin);
}

function buildCsp(nonce: string) {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "connect-src 'self'",
    "object-src 'none'",
  ].join("; ");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);

  // data-export/import: auth happens in the route (admin session or setup
  // secret). Keep them public in middleware so edge hosts that omit Secrets
  // from middleware env still reach the Node handler.
  const isPublic =
    pathname === "/login" ||
    pathname === "/setup" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/health") ||
    MIGRATE_API_PATHS.has(pathname) ||
    pathname.startsWith("/_next") ||
    pathname === "/hero-ometepe.jpg" ||
    pathname === "/favicon.ico";

  if (pathname.startsWith("/api/") && !sameOriginMutation(request)) {
    return NextResponse.json(
      { error: "Ongeldige herkomst van het verzoek." },
      { status: 403 },
    );
  }

  const key = await secretKey();
  const token = request.cookies.get(COOKIE)?.value;
  let valid = false;
  if (token && key) {
    try {
      await jwtVerify(token, key);
      valid = true;
    } catch {
      valid = false;
    }
  }

  const bootstrapMigrate = hasBootstrapMigrateSecret(request);
  if (!isPublic && !valid && !bootstrapMigrate) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Niet ingelogd." }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const response = NextResponse.redirect(url);
    response.headers.set("Content-Security-Policy", buildCsp(nonce));
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    return response;
  }

  if ((pathname === "/login" || pathname === "/setup") && valid) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    const response = NextResponse.redirect(url);
    response.headers.set("Content-Security-Policy", buildCsp(nonce));
    return response;
  }

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", buildCsp(nonce));
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Referrer-Policy",
    "strict-origin-when-cross-origin",
  );
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
