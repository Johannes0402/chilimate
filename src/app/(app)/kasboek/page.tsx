import { BudgetBookingsPanel } from "@/components/budget-bookings-panel";
import { PageIntro } from "@/components/hint";
import { KasboekClient } from "@/components/kasboek-client";
import { getSessionUser } from "@/lib/auth";
import {
  amsterdamToday,
  defaultContributionMonth,
  ensureLocalFinanceAdmins,
  isFinanceAdmin,
  listBudgetBookings,
  listBudgetPots,
} from "@/lib/budget-pots";
import { openCommunityClaimBalances } from "@/lib/open-community-claims";
import {
  claimRepaymentsPaidByClaimId,
  getFxRates,
  listActiveInvestorUnits,
  listTransactions,
} from "@/lib/queries";
import { redirect } from "next/navigation";

export default async function KasboekPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  await ensureLocalFinanceAdmins();
  const [transactions, fxRates, claimPaid, pots, bookings, canBook, investors] = await Promise.all([
    listTransactions(),
    getFxRates(),
    claimRepaymentsPaidByClaimId(),
    listBudgetPots(),
    listBudgetBookings(),
    isFinanceAdmin(user.id),
    listActiveInvestorUnits(),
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
        hint="Op telefoon: gebruik Boeken onderaan, vul bedrag + bon in, en dien in. Filter op ‘Te keuren’ voor openstaande bonnen, of op ‘Nog terug te betalen’ voor goedgekeurde voorschotten. Elke boeking staat eerst in euro. Het dollarbedrag staat eronder ter referentie, met de huidige koers. Goedkeuren doet altijd een andere admin. Een foute boeking, bijvoorbeeld Community-kas in plaats van Voorgeschoten (privé), kan de boeker of een admin aanpassen. Daarna moet een andere admin opnieuw goedkeuren. Afvinken van een terugbetaling is handmatig en wijzigt de kasstand niet. Betalingen boven $200: vink aan dat 2 medeinvesteerders akkoord zijn."
      />
      <div id="budgetboekingen">
        <BudgetBookingsPanel
          pots={pots.map((pot) => ({
            id: pot.id,
            label: pot.label,
            monthly_eur: pot.monthly_eur,
            sort_order: pot.sort_order,
          }))}
          investors={investors}
          bookings={bookings}
          canBook={canBook}
          userId={user.id}
          defaultMonth={defaultContributionMonth(amsterdamToday())}
          fxRates={fxRates}
        />
      </div>
      <KasboekClient
        user={user}
        transactions={transactions}
        fxRates={fxRates}
        openClaims={openClaims}
      />
    </div>
  );
}
