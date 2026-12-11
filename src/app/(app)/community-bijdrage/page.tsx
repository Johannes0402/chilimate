import { DuesManager } from "@/components/dues-manager";
import { DuesYearTabs } from "@/components/dues-year-tabs";
import { PageIntro } from "@/components/hint";
import { getSessionUser } from "@/lib/auth";
import { money } from "@/lib/format";
import {
  communityDueStatus,
  getCommunityDueSettings,
  listInvestors,
} from "@/lib/queries";

export default async function CommunityDuesPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const user = await getSessionUser();
  const params = await searchParams;
  const settings = await getCommunityDueSettings();
  const years = [settings.startYear, settings.startYear + 1];
  const requested = Number(params.year);
  const year = years.includes(requested) ? requested : settings.startYear;
  const [status, investors] = await Promise.all([
    communityDueStatus(year),
    listInvestors(),
  ]);

  const isUpcoming = year > settings.startYear;

  return (
    <div>
      <PageIntro
        title={`Jaarbijdrage ${year}`}
        description={`Vanaf 1 januari ${settings.startYear} legt elke investeerder ${money(settings.annualDueEur, "EUR")} per jaar in voor community-kosten — of maandelijks ${money(settings.annualDueEur / 12, "EUR")} (≈ ${money(settings.annualDueUsd)} / ≈ ${money(settings.annualDueUsd / 12)} live USD).`}
        hint="Dit staat los van de (kapitaal)inleg voor land/bouw. Een geregistreerde betaling telt automatisch mee in de kasstand. EUR is leidend; USD volgt de live koers."
      />

      <DuesYearTabs years={years} activeYear={year} />

      <section className="mb-8 max-w-2xl rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Waarvoor is deze bijdrage?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          De jaarbijdrage geldt voor alle actieve investeerders. Hiermee dekken we
          gezamenlijk het onderhoud van het terrein en de aanleg van benodigde
          faciliteiten. Grotere investeringen gebeuren altijd in overleg met alle
          actieve investeerders.
          {isUpcoming ? (
            <>
              {" "}
              Tabblad {year} is voor het komende jaar — status en betalingen staan
              hier apart van {settings.startYear}.
            </>
          ) : null}
        </p>
      </section>

      {user ? (
        <DuesManager
          user={user}
          year={year}
          annualDueEur={settings.annualDueEur}
          monthlyDueEur={settings.annualDueEur / 12}
          annualDueUsd={settings.annualDueUsd}
          monthlyDueUsd={settings.annualDueUsd / 12}
          fx={settings.fx}
          status={status}
          investors={investors
            .filter((i) => !i.display_name.toLowerCase().includes("open plek"))
            .map((i) => ({ id: i.id, display_name: i.display_name }))}
        />
      ) : null}
    </div>
  );
}
