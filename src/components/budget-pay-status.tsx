import { Badge } from "@/components/ui/badge";
import type { InvestorPayStatus } from "@/lib/budget-pots";
import { MONTHLY_INVESTOR_EUR, monthLabels } from "@/lib/budget-split";
import { money } from "@/lib/format";

export function BudgetPayStatus({
  rows,
  year,
}: {
  rows: InvestorPayStatus[];
  year: number;
}) {
  const months = monthLabels();
  const behind = rows.filter((row) => row.status === "achter");
  const onTime = rows.filter((row) => row.status === "op_tijd" || row.status === "vooruit");

  return (
    <section className="mb-6 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
      <h2 className="font-heading text-xl font-semibold">Betalingen {year}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Elke investeerder legt {money(MONTHLY_INVESTOR_EUR, "EUR")} per maand in. Een maand telt als
        betaald na een goedgekeurde inboeking. Wie minder heeft ingeboekt dan de maanden die al
        begonnen zijn, staat als achter.
      </p>
      <p className="mt-2 text-sm">
        {rows[0]?.months_due === 0
          ? `De maandelijkse bijdrage voor ${year} is nog niet begonnen.`
          : `${onTime.length} op tijd, ${behind.length} achter.`}
      </p>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Nog geen actieve investeerders.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((row) => {
            const paidMonths = Math.min(12, Math.floor(row.months_paid + 0.001));
            return (
              <article key={row.investor_id} className="rounded-xl border bg-background/70 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{row.display_name}</p>
                    <p className="text-sm text-muted-foreground">
                      Ingeboekt {money(row.paid_eur, "EUR")}
                      {row.months_due > 0 ? ` · verwacht ${money(row.expected_eur, "EUR")}` : ""}
                      {row.pending_eur > 0 ? ` · ${money(row.pending_eur, "EUR")} te keuren` : ""}
                    </p>
                  </div>
                  <StatusBadge status={row.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {months.map((label, index) => {
                    const paid = index < paidMonths;
                    const due = index < row.months_due;
                    return (
                      <span
                        key={label}
                        className={
                          paid
                            ? "rounded-md bg-[var(--canopy)]/15 px-1.5 py-0.5 text-xs font-medium text-[var(--canopy)]"
                            : due
                              ? "rounded-md bg-[#b42318]/10 px-1.5 py-0.5 text-xs text-[#b42318]"
                              : "rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
                        }
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function StatusBadge({ status }: { status: InvestorPayStatus["status"] }) {
  if (status === "op_tijd") {
    return <Badge className="bg-[var(--canopy)] text-white hover:bg-[var(--canopy)]">Op tijd</Badge>;
  }
  if (status === "vooruit") {
    return <Badge className="bg-[var(--canopy)] text-white hover:bg-[var(--canopy)]">Vooruit</Badge>;
  }
  if (status === "achter") {
    return (
      <Badge variant="outline" className="border-[#b42318]/50 text-[#b42318]">
        Achter
      </Badge>
    );
  }
  return <Badge variant="outline">Nog niet verschuldigd</Badge>;
}
