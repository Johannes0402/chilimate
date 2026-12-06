import { PageIntro } from "@/components/hint";
import { DuesManager } from "@/components/dues-manager";
import { getSessionUser } from "@/lib/auth";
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
        description={`Vanaf 1 januari ${settings.startYear} legt elke investeerder ${settings.annualDueUsd.toLocaleString("nl-NL", { style: "currency", currency: "USD" })} per jaar in voor community-kosten — of maandelijks ${ (settings.annualDueUsd / 12).toLocaleString("nl-NL", { style: "currency", currency: "USD" })}.`}
        hint="Dit staat los van de (kapitaal)inleg voor land/bouw. Hier zie je wie bij is en wie nog due is."
      />
      {user ? (
        <DuesManager
          user={user}
          year={year}
          annualDueUsd={settings.annualDueUsd}
          monthlyDueUsd={settings.annualDueUsd / 12}
          status={status}
          investors={investors
            .filter((i) => !i.display_name.toLowerCase().includes("nieuwe plek"))
            .map((i) => ({ id: i.id, display_name: i.display_name }))}
        />
      ) : null}
    </div>
  );
}
