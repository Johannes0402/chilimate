import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import {
  clearVaultFailures,
  recordVaultFailure,
  setVaultPassword,
  setVaultUnlockCookie,
  vaultAttemptsBlocked,
  vaultPasswordConfigured,
  vaultPasswordMatches,
} from "@/lib/vault";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    let body: { password?: string; current_password?: string };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const password = body.password ?? "";
    if (password.length < 8 || password.length > 200) {
      return NextResponse.json(
        { error: "Kies een kluiswachtwoord van minstens 8 tekens." },
        { status: 400 },
      );
    }

    if (await vaultPasswordConfigured()) {
      if (await vaultAttemptsBlocked(admin.id)) {
        return NextResponse.json(
          {
            error:
              "Te veel mislukte pogingen. Wacht een kwartier en probeer opnieuw.",
          },
          { status: 429 },
        );
      }
      const current = body.current_password ?? "";
      if (!current || !(await vaultPasswordMatches(current))) {
        await recordVaultFailure(admin.id);
        return NextResponse.json(
          { error: "Het huidige kluiswachtwoord klopt niet." },
          { status: 401 },
        );
      }
    }

    await setVaultPassword(password);
    await clearVaultFailures(admin.id);
    await setVaultUnlockCookie(admin.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("vault password failed", error);
    return NextResponse.json(
      { error: "Kluiswachtwoord opslaan mislukt." },
      { status: 500 },
    );
  }
}
