import { PageIntro } from "@/components/hint";
import { KasboekClient } from "@/components/kasboek-client";
import { getSessionUser } from "@/lib/auth";
import { openCommunityClaimBalances } from "@/lib/open-community-claims";
import {
  claimRepaymentsPaidByClaimId,
  getFxRates,
  listTransactions,
} from "@/lib/queries";
import { redirect } from "next/navigation";

export default async function KasboekPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const [transactions, fxRates, claimPaid] = await Promise.all([
    listTransactions(),
    getFxRates(),
    claimRepaymentsPaidByClaimId(),
  ]);
  const openClaims = openCommunityClaimBalances(
    claimPaid,
    fxRates.eurUsd,
  ).filter((c) => !c.settled);

  return (
    <div>
      <PageIntro
        title="Kasboek"
        description="Alles wat in of uit gaat: uit de community-kas of voorgeschoten door iemand. Koppel een boeking aan openstaande community-gelden om het rode dashboard-totaal te verlagen. Een goedgekeurd voorschot blijft open tot een admin afvinkt dat het is terugbetaald."
        hint="Op telefoon: gebruik Boeken onderaan, vul bedrag + bon in, en dien in. Filter op ‘Te keuren’ voor openstaande bonnen, of op ‘Nog terug te betalen’ voor goedgekeurde voorschotten. Bij elke boeking staat het dollarbedrag ook in euro, met de huidige koers, zodat een terugbetaling in euro kan. Goedkeuren doet altijd een andere admin. Een foute boeking, bijvoorbeeld Community-kas in plaats van Voorgeschoten (privé), kan de boeker of een admin aanpassen. Daarna moet een andere admin opnieuw goedkeuren. Afvinken van een terugbetaling is handmatig en wijzigt de kasstand niet. Betalingen boven $200: vink aan dat 2 medeinvesteerders akkoord zijn."
      />
      <KasboekClient
        user={user}
        transactions={transactions}
        fxRates={fxRates}
        openClaims={openClaims}
      />
    </div>
  );
}
