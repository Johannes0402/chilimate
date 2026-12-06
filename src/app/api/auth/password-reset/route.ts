import { NextResponse } from "next/server";
import { requestPasswordReset } from "@/lib/account-security";
import { resolveAuthSecret } from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    if (!resolveAuthSecret()) {
      return NextResponse.json(
        { error: "Server is nog niet geconfigureerd." },
        { status: 503 },
      );
    }

    const body = (await request.json()) as { email?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    if (!email) {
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
