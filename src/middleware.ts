import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "chilimate_session";

async function secretKey(): Promise<Uint8Array | null> {
  const raw = (process.env.AUTH_SECRET ?? "").trim();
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

function allowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>();
  try {
    allowed.add(canonicalOrigin(request.nextUrl.origin));
  } catch {
    // ignore
  }
  const proto = requestProto(request);
  for (const header of ["x-forwarded-host", "host"]) {
    const value = request.headers.get(header)?.split(",")[0]?.trim();
    if (!value) continue;
    try {
      allowed.add(canonicalOrigin(`${proto}://${value}`));
    } catch {
      // ignore
    }
  }
  return allowed;
}

function hostnameOf(originOrUrl: string) {
  return new URL(originOrUrl).hostname.replace(/^127\.0\.0\.1$/, "localhost");
}

function isTrustedPublicHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "chilimate.apps.grok.bot" ||
    hostname.endsWith(".apps.grok.bot")
  );
}

function originAllowed(request: NextRequest, raw: string) {
  const allowed = allowedOrigins(request);
  const canonical = canonicalOrigin(raw);
  if (allowed.has(canonical)) return true;
  const host = hostnameOf(raw);
  for (const item of allowed) {
    try {
      if (hostnameOf(item) === host) return true;
    } catch {
      // ignore
    }
  }
  // Live Grok apps often show a public Origin while Host is internal.
  if (isTrustedPublicHost(host)) return true;
  return false;
}

function sameOriginMutation(request: NextRequest) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return true;
  }

  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site") return false;
  if (site === "same-origin" || site === "same-site") return true;

  // Custom header requires a CORS preflight cross-site; we don't allow CORS.
  if (request.headers.get("x-chilimate-csrf") === "1") return true;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return originAllowed(request, origin);
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return originAllowed(request, referer);
    } catch {
      return false;
    }
  }

  // Authenticated cookie + SameSite=Lax already blocks classic cross-site POST.
  if (request.cookies.get(COOKIE)?.value) return true;

  return false;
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

  const isPublic =
    pathname === "/login" ||
    pathname === "/setup" ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/health") ||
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

  if (!isPublic && !valid) {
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
