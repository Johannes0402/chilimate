import Link from "next/link";
import { redirect } from "next/navigation";
import { SetupForm } from "@/components/setup-form";
import { countUsers } from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export default async function SetupPage() {
  let bootError: string | null = null;
  try {
    await ensureSeeded();
    if ((await countUsers()) > 0) redirect("/login");
  } catch (error) {
    bootError =
      error instanceof Error
        ? error.message
        : "Database of setup is tijdelijk niet bereikbaar.";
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
                Setup kan nu niet starten door een serverfout. Vernieuw de pagina
                of probeer opnieuw na een herpublicatie.
              </p>
              <p className="mt-3 rounded-lg bg-secondary/70 px-3 py-2 text-xs text-muted-foreground">
                {bootError}
              </p>
              <Link href="/login" className="mt-4 inline-block text-sm text-[var(--canopy)]">
                ← Terug
              </Link>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                Eenmalig: kies een sterk wachtwoord (min. 10 tekens) voor de twee
                start-admins. Daarna is deze pagina dicht.
              </p>
              <SetupForm />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
