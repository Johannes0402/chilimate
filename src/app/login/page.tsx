import { LoginForm } from "@/components/login-form";
import { DEFAULT_PASSWORD } from "@/lib/seed";

export default function LoginPage() {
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
            Chilimate
          </h1>
          <p className="mt-4 text-base leading-relaxed text-white/85 md:text-lg">
            Het gedeelde overzicht voor investeerders: kas, inleg, jaarbijdrage,
            begroting en vergaderingen — zonder Excel-chaos.
          </p>
        </div>

        <div className="w-full max-w-md animate-fade-up-delay rounded-2xl border border-white/15 bg-[rgba(255,253,248,0.94)] p-6 shadow-2xl backdrop-blur md:p-8">
          <h2 className="font-heading text-2xl font-semibold text-foreground">Inloggen</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Alleen community-leden. Iedereen ziet dezelfde cijfers; admins
            keuren wijzigingen goed.
          </p>
          <LoginForm />
          <p className="mt-4 rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Startaccounts: <span className="font-medium text-foreground">tessafrunt@proton.me</span> en{" "}
            <span className="font-medium text-foreground">johannes0402@proton.me</span>.
            Tijdelijk wachtwoord: <span className="font-medium text-foreground">{DEFAULT_PASSWORD}</span>
            — wijzig dit zodra jullie live gaan.
          </p>
        </div>
      </div>
    </div>
  );
}
