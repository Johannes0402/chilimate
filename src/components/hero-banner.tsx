export function HeroBanner({
  communityName,
  userName,
}: {
  communityName: string;
  userName: string;
}) {
  return (
    <section className="relative mb-8 overflow-hidden rounded-2xl border border-white/10 shadow-[0_20px_60px_-30px_rgba(20,40,30,0.55)]">
      <div className="relative min-h-[220px] md:min-h-[280px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-ometepe.jpg"
          alt="Zonsondergang boven Concepción, Ometepe — Chilamate"
          className="absolute inset-0 h-full w-full object-cover object-[center_40%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[rgba(18,32,28,0.82)] via-[rgba(18,32,28,0.45)] to-[rgba(18,32,28,0.15)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[rgba(18,32,28,0.55)] via-transparent to-transparent" />
        <div className="relative z-10 flex h-full min-h-[220px] flex-col justify-end p-6 md:min-h-[280px] md:p-8">
          <p className="text-xs font-medium uppercase tracking-[0.22em] text-[var(--sunset)]">
            Ometepe · Nicaragua
          </p>
          <h1 className="font-heading mt-2 max-w-xl text-3xl font-semibold leading-tight text-white md:text-5xl">
            {communityName}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/85 md:text-base">
            Welkom {userName}. Hier zie je in één oogopslag wat er in de kas zit,
            wie wat heeft ingelegd, en wat er nog openstaat.
          </p>
        </div>
      </div>
    </section>
  );
}
