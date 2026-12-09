import { PageIntro, Hint } from "@/components/hint";
import { ContributionForm } from "@/components/contribution-form";
import { InvestorForm } from "@/components/investor-form";
import { InvestorsAdmin } from "@/components/investors-admin";
import { OpenCorrections } from "@/components/open-corrections";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSessionUser } from "@/lib/auth";
import { money, num } from "@/lib/format";
import { getSetting, listInvestors } from "@/lib/queries";

export default async function InvestorsPage() {
  const user = await getSessionUser();
  const isAdmin = user?.role === "admin";
  const investors = await listInvestors();
  const allInvestors = isAdmin
    ? await listInvestors({ includeInactive: true })
    : investors;
  const openCorrections = isAdmin
    ? await getSetting("nicarevolut_open_items")
    : null;

  return (
    <div>
      <PageIntro
        title="Investeerders"
        description="Kapitaalinleg per unit: target versus wat er al gestort is."
        hint="Negatief ‘nog in te leggen’ betekent dat iemand al boven target zit. De jaarbijdrage vanaf 2027 staat onder Jaarbijdrage."
      />

      <div className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unit</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Ingelegd</TableHead>
              <TableHead>Saldo</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {investors.map((inv) => {
              const paid = num(inv.contributed_usd);
              const target = num(inv.target_usd);
              const gap = target - paid;
              return (
                <TableRow key={inv.id}>
                  <TableCell>
                    <p className="font-medium">{inv.display_name}</p>
                    {inv.notes ? (
                      <p className="mt-1 max-w-xs text-xs text-muted-foreground whitespace-pre-wrap">
                        {inv.notes}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    {inv.target_eur != null && Number(inv.target_eur) > 0 ? (
                      <>
                        <span>{money(Number(inv.target_eur), "EUR")}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          ≈ {money(target)} live
                        </span>
                      </>
                    ) : (
                      money(target)
                    )}
                  </TableCell>
                  <TableCell>{money(paid)}</TableCell>
                  <TableCell className={gap > 0 ? "text-[#b42318]" : "text-[var(--canopy)]"}>
                    {money(gap)}
                  </TableCell>
                  <TableCell>
                    {gap <= 0 ? (
                      <Badge className="bg-[var(--canopy)] text-white">Compleet</Badge>
                    ) : (
                      <Badge variant="outline" className="border-[#c9844c] text-[#8a5a28]">
                        Open
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {isAdmin ? (
        <div className="mt-8 space-y-6">
          <OpenCorrections items={openCorrections} />
          <InvestorsAdmin investors={allInvestors} />
          <div className="grid gap-6 lg:grid-cols-2">
            <InvestorForm />
            <ContributionForm
              investors={investors.map((i) => ({
                id: i.id,
                display_name: i.display_name,
              }))}
            />
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <Hint>Alleen admins kunnen inleg of nieuwe units toevoegen.</Hint>
        </div>
      )}
    </div>
  );
}
