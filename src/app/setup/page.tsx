import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupForm } from "@/components/setup-form";
import {
  countUsers,
  resolveAdminBootstrapPassword,
  resolveSetupBootstrapSecret,
} from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  let bootError = false;
  let bootstrapReady = false;
  let setupCodeLength = 0;
  try {
    await ensureSeeded();
    if ((await countUsers()) > 0) redirect("/login");
    const setupSecret = resolveSetupBootstrapSecret();
    setupCodeLength = setupSecret?.length ?? 0;
    bootstrapReady =
      Boolean(setupSecret) && Boolean(resolveAdminBootstrapPassword());
  } catch {
    bootError = true;
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hero-ometepe.jpg"
        alt="Zonsondergang boven Concepción, Ometepe"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-[rgba(16,28,24,0.6)]" />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-lg items-center px-4 py-12">
        <div className="w-full rounded-2xl border border-white/15 bg-[rgba(255,253,248,0.95)] p-6 shadow-2xl backdrop-blur md:p-8">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-[var(--canopy)]">
            Chilimate
          </p>
          <h1 className="font-heading mt-2 text-2xl font-semibold">Eerste setup</h1>
          {bootError ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Setup kan nu niet starten. Vernieuw de pagina of probeer later opnieuw.
              </p>
              <Link href="/login" className="mt-4 inline-block text-sm text-[var(--canopy)]">
                ← Terug
              </Link>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Eenmalig: vul de setup-code in. Het wachtwoord voor
                johannes0402@proton.me komt uit Secrets
                (ADMIN_BOOTSTRAP_PASSWORD). Daarna is deze pagina dicht.
              </p>
              <SetupForm
                bootstrapReady={bootstrapReady}
                setupCodeLength={setupCodeLength}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
