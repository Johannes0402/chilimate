import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import {
  clearVaultFailures,
  recordVaultFailure,
  setVaultUnlockCookie,
  vaultAttemptsBlocked,
  vaultPasswordConfigured,
  vaultPasswordMatches,
} from "@/lib/vault";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!(await vaultPasswordConfigured())) {
      return NextResponse.json(
        { error: "De kluis is nog niet ingesteld." },
        { status: 409 },
      );
    }

    if (await vaultAttemptsBlocked(user.id)) {
      return NextResponse.json(
        { error: "Te veel mislukte pogingen. Wacht een kwartier en probeer opnieuw." },
        { status: 429 },
      );
    }

    let body: { password?: string };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const password = body.password ?? "";
    if (!password || !(await vaultPasswordMatches(password))) {
      await recordVaultFailure(user.id);
      return NextResponse.json(
        {
          error:
            "Kluiswachtwoord klopt niet. Gebruik het gedeelde kluiswachtwoord, niet je persoonlijke inlogwachtwoord.",
        },
        { status: 401 },
      );
    }

    await clearVaultFailures(user.id);
    await setVaultUnlockCookie(user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("vault unlock failed", error);
    return NextResponse.json({ error: "Kluis openen mislukt." }, { status: 500 });
  }
}
