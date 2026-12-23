import Link from "next/link";
import { redirect } from "next/navigation";
import { BootWait } from "@/components/boot-wait";
import { LoginForm } from "@/components/login-form";
import { countUsers, getSessionUser } from "@/lib/auth";
import { safeOnlineMeetingNext } from "@/lib/online-meeting";
import { processProposalJobs } from "@/lib/proposal-jobs";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const nextPath = safeOnlineMeetingNext((await searchParams).next) ?? "/";
  // Full session check (DB + epoch) — not JWT-only — so we never loop with middleware.
  try {
    const user = await getSessionUser();
    if (user) redirect(nextPath);
  } catch {
    // Fall through to the login form if auth/DB is briefly unavailable.
  }

  let needsSetup = true;
  let bootError = false;
  try {
    needsSetup = (await countUsers()) === 0;
    if (!needsSetup) {
      await processProposalJobs().catch(() => undefined);
    }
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
      <div className="absolute inset-0 bg-[rgba(16,28,24,0.55)]" />
      <div className="absolute inset-0 bg-gradient-to-r from-[rgba(16,28,24,0.85)] via-[rgba(16,28,24,0.55)] to-transparent" />

      <div className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-10 px-4 py-12 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl animate-fade-up text-white">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-[var(--sunset)]">
            Ometepe · Community hub
          </p>
          <h1 className="font-heading mt-3 text-4xl font-semibold leading-tight md:text-5xl">
            Chilamate
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white/85 md:text-lg">
            Het gedeelde overzicht voor investeerders: kas, inleg, jaarbijdrage,
            voorstellen, begroting en vergaderingen — zonder Excel-chaos.
          </p>
        </div>

        <div className="w-full max-w-md animate-fade-up-delay rounded-2xl border border-white/15 bg-[rgba(255,253,248,0.94)] p-6 shadow-2xl backdrop-blur md:p-8">
          {bootError ? (
            <BootWait />
          ) : needsSetup ? (
            <>
              <h2 className="font-heading text-2xl font-semibold text-foreground">
                Eerste setup
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Er zijn nog geen accounts. Activeer de eerste admin met de
                setup-code (wachtwoord komt uit Secrets).
              </p>
              <Link
                href="/setup"
                className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                Naar setup
              </Link>
            </>
          ) : (
            <>
              <h2 className="font-heading text-2xl font-semibold text-foreground">
                Inloggen
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Alleen met een account dat een admin heeft aangemaakt. Geen open
                registratie.
              </p>
              <LoginForm nextPath={nextPath} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
