import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const COOKIE = "chilimate_session";

function secretKey(): Uint8Array | null {
  const raw = (process.env.AUTH_SECRET ?? "").trim();
  if (!raw) return null;
  return new TextEncoder().encode(raw);
}

function canonicalOrigin(raw: string) {
  const url = new URL(raw);
  const host = url.hostname === "127.0.0.1" ? "localhost" : url.hostname;
  const port = url.port ? `:${url.port}` : "";
  return `${url.protocol}//${host}${port}`;
}

function sameOriginMutation(request: NextRequest) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return true;
  }

  const expected = canonicalOrigin(request.nextUrl.origin);
  const origin = request.headers.get("origin");
  if (!origin) {
    // Same-site form posts sometimes omit Origin; require matching Referer.
    const referer = request.headers.get("referer");
    if (!referer) return false;
    try {
      return canonicalOrigin(referer) === expected;
    } catch {
      return false;
    }
  }
  try {
    return canonicalOrigin(origin) === expected;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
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

  const key = secretKey();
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
    return NextResponse.redirect(url);
  }

  if ((pathname === "/login" || pathname === "/setup") && valid) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
