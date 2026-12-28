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
import { EuroAmount } from "@/components/euro-amount";
import { getSessionUser } from "@/lib/auth";
import { num } from "@/lib/format";
import {
  getFxRates,
  getSetting,
  listInvestorMembers,
  listInvestors,
  listUsers,
} from "@/lib/queries";

function capitalTarget(inv: { target_eur: string | null; target_usd: string }) {
  if (inv.target_eur != null && Number(inv.target_eur) > 0) {
    return num(inv.target_eur);
  }
  return num(inv.target_usd);
}

function capitalPaid(inv: { contributed_eur?: string; contributed_usd?: string }) {
  return num(inv.contributed_eur ?? inv.contributed_usd ?? "0");
}

function StatusBadge({ gap }: { gap: number }) {
  return gap <= 0 ? (
    <Badge className="bg-[var(--canopy)] text-white">Compleet</Badge>
  ) : (
    <Badge variant="outline" className="border-[#c9844c] text-[#8a5a28]">
      Open
    </Badge>
  );
}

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
  const [users, members] = isAdmin
    ? await Promise.all([listUsers(), listInvestorMembers()])
    : [[], []];
  const unitByUser = new Map(
    members.map((member) => [member.user_id, member.investor_name ?? null]),
  );
  const rates = await getFxRates();

  return (
    <div>
      <PageIntro
        title="Investeerders"
        description="Kapitaalinleg per unit: target versus wat er al gestort is."
        hint="Inleg en targets staan in euro. Het dollarbedrag eronder is de live omrekening, ter referentie. Negatief ‘nog in te leggen’ betekent dat iemand al boven target zit. De jaarbijdrage vanaf 2026 staat onder Jaarbijdrage."
      />

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {investors.map((inv) => {
          const paid = capitalPaid(inv);
          const target = capitalTarget(inv);
          const gap = target - paid;
          return (
            <article
              key={inv.id}
              className="rounded-2xl border bg-card/90 p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{inv.display_name}</p>
                  {inv.notes ? (
                    <p className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">
                      {inv.notes}
                    </p>
                  ) : null}
                </div>
                <StatusBadge gap={gap} />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">Target</dt>
                  <dd className="mt-0.5 font-medium">
                    <EuroAmount eur={target} rates={rates} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Ingelegd</dt>
                  <dd className="mt-0.5 font-medium">
                    <EuroAmount eur={paid} rates={rates} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Saldo</dt>
                  <dd
                    className={`mt-0.5 font-medium ${
                      gap > 0 ? "text-[#b42318]" : "text-[var(--canopy)]"
                    }`}
                  >
                    <EuroAmount eur={gap} rates={rates} />
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden rounded-2xl border bg-card/90 p-5 shadow-sm md:block">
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
              const paid = capitalPaid(inv);
              const target = capitalTarget(inv);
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
                    <EuroAmount eur={target} rates={rates} />
                  </TableCell>
                  <TableCell>
                    <EuroAmount eur={paid} rates={rates} />
                  </TableCell>
                  <TableCell className={gap > 0 ? "text-[#b42318]" : "text-[var(--canopy)]"}>
                    <EuroAmount eur={gap} rates={rates} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge gap={gap} />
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
          <InvestorsAdmin investors={allInvestors} members={members} rates={rates} />
          <div className="grid gap-6 lg:grid-cols-2">
            <InvestorForm
              accounts={users
                .filter((account) => account.active)
                .map((account) => ({
                  id: account.id,
                  name: account.name,
                  email: account.email,
                  investorName: unitByUser.get(account.id) ?? null,
                }))}
            />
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
