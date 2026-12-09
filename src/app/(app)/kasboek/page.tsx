import { PageIntro } from "@/components/hint";
import { KasboekClient } from "@/components/kasboek-client";
import { getSessionUser } from "@/lib/auth";
import { getFxRates, listTransactions } from "@/lib/queries";
import { redirect } from "next/navigation";

export default async function KasboekPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const [transactions, fxRates] = await Promise.all([
    listTransactions(),
    getFxRates(),
  ]);

  return (
    <div>
      <PageIntro
        title="Kasboek"
        description="Alles wat in of uit gaat: uit de community-kas of voorgeschoten door iemand."
        hint="Op telefoon: gebruik Boeken onderaan, vul bedrag + bon in, en dien in. Filter op ‘Te keuren’ voor openstaande bonnen. Goedkeuren doet altijd een andere admin."
      />
      <KasboekClient user={user} transactions={transactions} fxRates={fxRates} />
    </div>
  );
}
