export function HeroBanner({
  communityName,
  userName,
}: {
  communityName: string;
  userName: string;
}) {
  return (
    <section className="relative mb-6 overflow-hidden rounded-2xl border border-white/10 shadow-[0_20px_60px_-30px_rgba(20,40,30,0.55)] md:mb-8">
      <div className="relative min-h-[160px] md:min-h-[280px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-ometepe.jpg"
          alt="Zonsondergang boven Concepción, Ometepe — Chilamate"
          className="absolute inset-0 h-full w-full object-cover object-[center_40%]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[rgba(18,32,28,0.82)] via-[rgba(18,32,28,0.45)] to-[rgba(18,32,28,0.15)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[rgba(18,32,28,0.55)] via-transparent to-transparent" />
        <div className="relative z-10 flex h-full min-h-[160px] flex-col justify-end p-4 md:min-h-[280px] md:p-8">
          <p className="text-[0.65rem] font-medium uppercase tracking-[0.22em] text-[var(--sunset)] md:text-xs">
            Ometepe · Nicaragua
          </p>
          <h1 className="font-heading mt-1.5 max-w-xl text-2xl font-semibold leading-tight text-white md:mt-2 md:text-5xl">
            {communityName}
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/85 md:mt-3 md:text-base">
            <span className="md:hidden">Welkom {userName}.</span>
            <span className="hidden md:inline">
              Welkom {userName}. Hier zie je in één oogopslag wat er in de kas zit,
              wie wat heeft ingelegd, en wat er nog openstaat.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
