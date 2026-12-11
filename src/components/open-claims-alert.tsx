import { money } from "@/lib/format";
import {
  OPEN_COMMUNITY_CLAIMS,
  openCommunityClaimsTotalUsd,
} from "@/lib/open-community-claims";

/** Dashboard callout: open claims visible to every signed-in member. */
export function OpenClaimsAlert() {
  const total = openCommunityClaimsTotalUsd();
  const expliciet = OPEN_COMMUNITY_CLAIMS.filter((c) => c.group === "expliciet");
  const overleg = OPEN_COMMUNITY_CLAIMS.filter((c) => c.group === "overleg");

  return (
    <section
      aria-labelledby="open-claims-heading"
      className="mb-8 rounded-2xl border-2 border-[#b42318]/45 bg-[color-mix(in_oklab,#b42318_8%,var(--background))] p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#b42318]">
            Openstaand — besluit nodig
          </p>
          <h2
            id="open-claims-heading"
            className="font-heading mt-1 text-xl font-semibold text-[#8f1d14] md:text-2xl"
          >
            Openstaande community-gelden
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6b1a12]/90">
            Dit zijn investeringen door uitstappende deelnemers én uitgaven door
            individuele investeerders die (nog) niet via de community-kas zijn
            verrekend. Chilamate moet hierover een duidelijk besluit nemen: wat
            neemt de community over, wat blijft privé, en hoe wordt afgewikkeld?
          </p>
        </div>
        <div className="rounded-xl border border-[#b42318]/35 bg-[#b42318]/10 px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-[#b42318]">
            Totaal open
          </p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[#8f1d14] md:text-3xl">
            {money(total)}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-[#8f1d14]">Expliciet open</h3>
          <ul className="mt-2 space-y-1.5">
            {expliciet.map((c) => (
              <li
                key={c.label}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="text-foreground/90">{c.label}</span>
                <span className="shrink-0 font-medium text-[#8f1d14]">
                  {money(c.amountUsd)}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#8f1d14]">
            Open overleg (nader te bepalen)
          </h3>
          <ul className="mt-2 space-y-1.5">
            {overleg.map((c) => (
              <li
                key={c.label}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="text-foreground/90">{c.label}</span>
                <span className="shrink-0 font-medium text-[#8f1d14]">
                  {money(c.amountUsd)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-4 border-t border-[#b42318]/25 pt-3 text-xs text-[#6b1a12]/85">
        Marius-lening voorland is hier niet meegenomen (gedekt). Bedragen staan
        niet in de kasstand — die is $0.
      </p>
    </section>
  );
}
