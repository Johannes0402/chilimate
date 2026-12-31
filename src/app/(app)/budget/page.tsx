import { BudgetBookingsPanel } from "@/components/budget-bookings-panel";
import { EuroAmount } from "@/components/euro-amount";
import { BudgetPayStatus } from "@/components/budget-pay-status";
import { PageIntro } from "@/components/hint";
import { getSessionUser } from "@/lib/auth";
import {
  BUDGET_YEAR,
  EXPECTED_COST_EUR,
  EXPECTED_INCOME_EUR,
  MONTHLY_INCOME_EUR,
  amsterdamToday,
  defaultContributionMonth,
  ensureLocalFinanceAdmins,
  isFinanceAdmin,
  listBudgetBookings,
  listBudgetPots,
  listInvestorPayStatus,
} from "@/lib/budget-pots";
import { getFxRates, listActiveInvestorUnits } from "@/lib/queries";
import { euroThenUsd, num, type FxRates } from "@/lib/format";
import Link from "next/link";
import { redirect } from "next/navigation";

const POT_COLORS = ["#2f6f4e", "#c9844c", "#3d6f8f", "#8a5a28", "#5c6b4a"];

export default async function BudgetPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  await ensureLocalFinanceAdmins();
  const [pots, bookings, canBook, investors, payStatus, rates] = await Promise.all([
    listBudgetPots(),
    listBudgetBookings(),
    isFinanceAdmin(user.id),
    listActiveInvestorUnits(),
    listInvestorPayStatus(),
    getFxRates(),
  ]);
  const inPots = pots.reduce((sum, pot) => sum + pot.balance_eur, 0);
  const monthlyTotal = pots.reduce((sum, pot) => sum + num(pot.monthly_eur), 0);

  return (
    <div>
      <PageIntro
        title="Budget"
        description={`Verdeling van het budget ${BUDGET_YEAR}: wat er per post verwacht wordt, hoeveel er per maand uit de community-inleg toebedeeld zou worden, en hoeveel er nu in elk potje zit.`}
        hint="De jaarbedragen zijn de middenwaarden uit de begroting 2027. Water en elektra hebben ook een budgetindicatie; die staat bij het potje. Inboeken gaat per investeerder en wordt verdeeld over de potjes. Afboeken gaat per potje. Alle potjes starten op € 0."
      />
      <p className="mb-4 text-sm">
        <Link href="/kasboek#budgetboekingen" className="underline underline-offset-4">
          Budgetboekingen in het kasboek
        </Link>
      </p>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard label="Verwachte inleg 2027" eur={EXPECTED_INCOME_EUR} rates={rates} note="6 × € 2.400" />
        <SummaryCard label="Per maand" eur={MONTHLY_INCOME_EUR} rates={rates} note="6 × € 200" />
        <SummaryCard
          label="Verwachte kosten"
          eur={EXPECTED_COST_EUR}
          rates={rates}
          note="Middenwaarde € 12.185 – € 13.435"
        />
        <SummaryCard label="Nu in de potjes" eur={inPots} rates={rates} note="Telt mee in de kasstand" />
      </div>

      <section className="mb-6 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-heading text-xl font-semibold">Verdeling over de potjes</h2>
          <p className="text-sm text-muted-foreground">
            Maandbedragen samen {euroThenUsd(monthlyTotal, rates)}
          </p>
        </div>
        <div className="flex h-4 overflow-hidden rounded-full bg-muted" aria-hidden>
          {pots.map((pot, index) => (
            <div
              key={pot.id}
              style={{
                width: `${num(pot.share_pct)}%`,
                background: POT_COLORS[index % POT_COLORS.length],
              }}
              title={`${pot.label} ${pot.share_pct}%`}
            />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {pots.map((pot, index) => (
            <li key={pot.id} className="flex items-center gap-2">
              <span
                className="size-2.5 rounded-full"
                style={{ background: POT_COLORS[index % POT_COLORS.length] }}
              />
              <span>
                {pot.label} · {num(pot.share_pct).toLocaleString("nl-NL", { maximumFractionDigits: 1 })}%
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="mb-6 grid gap-3 md:grid-cols-2">
        {pots.map((pot, index) => {
          const expected = num(pot.expected_eur);
          const filled = expected > 0 ? Math.min(100, Math.max(0, (pot.balance_eur / expected) * 100)) : 0;
          return (
            <article key={pot.id} className="rounded-2xl border bg-card/90 p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {pot.label}
                  </p>
                  <p className="font-heading mt-2 text-3xl font-semibold tracking-tight">
                    <EuroAmount eur={pot.balance_eur} rates={rates} />
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">In dit potje</p>
                </div>
                <span
                  className="mt-1 size-3 rounded-full"
                  style={{ background: POT_COLORS[index % POT_COLORS.length] }}
                />
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${filled}%`,
                    background: POT_COLORS[index % POT_COLORS.length],
                  }}
                />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Verwacht per jaar</dt>
                  <dd className="font-medium">{euroThenUsd(pot.expected_eur, rates)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Per maand toebedeeld</dt>
                  <dd className="font-medium">{euroThenUsd(pot.monthly_eur, rates)}</dd>
                </div>
              </dl>
              {pot.expected_note ? (
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{pot.expected_note}</p>
              ) : null}
            </article>
          );
        })}
      </div>

      <section className="mb-6 rounded-2xl border bg-card/90 p-4 text-sm leading-relaxed text-muted-foreground shadow-sm">
        <h2 className="font-heading text-base font-semibold text-foreground">Nog open in de begroting</h2>
        <p className="mt-2">
          Vanaf de watertoren moet er een leiding naar alle verbruikers. Vanaf de verdeelkast in de
          Rancho moeten er kabels naar alle woningen. Of dat community- of privékosten zijn, staat nog
          niet in deze potjes.
        </p>
        <p className="mt-2">
          Na de verwachte kosten blijft van de inleg ongeveer € 965 tot € 2.215 over. Dat bedrag zit in
          geen potje.
        </p>
      </section>

      <BudgetPayStatus rows={payStatus} rates={rates} />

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
        fxRates={rates}
      />
    </div>
  );
}

function SummaryCard({
  label,
  eur,
  rates,
  note,
}: {
  label: string;
  eur: number;
  rates: FxRates;
  note: string;
}) {
  return (
    <article className="rounded-2xl border bg-card/90 p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-heading mt-2 text-2xl font-semibold tracking-tight">
        <EuroAmount eur={eur} rates={rates} />
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}
