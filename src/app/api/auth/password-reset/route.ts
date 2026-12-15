import { NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/account-security";
import { resolveAuthSecret } from "@/lib/auth";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import {
  BodyTooLargeError,
  clientIp,
  readJsonLimited,
} from "@/lib/request-meta";

export async function POST(request: Request) {
  try {
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "Server is nog niet geconfigureerd." },
        { status: 503 },
      );
    }

    const ip = clientIp(request);
    const limited = await consumePersistentRateLimit(
      `pwreset:ip:${hashRateLimitPart(ip)}`,
      20,
      15 * 60 * 1000,
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: "Te veel aanvragen. Probeer later opnieuw." },
        { status: 429 },
      );
    }

    let body: { email?: string };
    try {
      body = await readJsonLimited(request, 8_192);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Vul je e-mail in." }, { status: 400 });
    }

    const email = body.email?.trim().toLowerCase() ?? "";
    if (!email || email.length > 254) {
      return NextResponse.json({ error: "Vul je e-mail in." }, { status: 400 });
    }

    await requestPasswordReset(email);

    // Always the same message (no account enumeration).
    return NextResponse.json({
      ok: true,
      message:
        "Als dit e-mailadres bestaat, staat de reset klaar voor admin-goedkeuring. Neem contact op met een admin.",
    });
  } catch {
    return NextResponse.json(
      { error: "Aanvraag mislukt. Probeer later opnieuw." },
      { status: 500 },
    );
  }
}
