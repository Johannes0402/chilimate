import { PageIntro } from "@/components/hint";
import { DuesManager } from "@/components/dues-manager";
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
  const year = Number(params.year ?? settings.startYear);
  const [status, investors] = await Promise.all([
    communityDueStatus(year),
    listInvestors(),
  ]);

  return (
    <div>
      <PageIntro
        title={`Jaarbijdrage ${year}`}
        description={`Vanaf 1 januari ${settings.startYear} legt elke investeerder ${money(settings.annualDueEur, "EUR")} per jaar in voor community-kosten — of maandelijks ${money(settings.annualDueEur / 12, "EUR")} (≈ ${money(settings.annualDueUsd)} / ≈ ${money(settings.annualDueUsd / 12)} live USD).`}
        hint="Dit staat los van de (kapitaal)inleg voor land/bouw. Hier zie je wie bij is en wie nog due is. EUR is leidend; USD volgt de live koers."
      />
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
