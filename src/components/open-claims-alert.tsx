import Link from "next/link";
import { MeerLezen } from "@/components/meer-lezen";
import { money, usdAsEuroThenUsd, usdToEur, type FxRates } from "@/lib/format";
import type { OpenCommunityClaimBalance } from "@/lib/open-community-claims";
import {
  MARIUS_ANNUAL_INTEREST_RATE,
  MARIUS_INVESTOR_SCENARIOS,
  MARIUS_REPAYMENT_MONTHS,
  claimDisplayEur,
  mariusAmortizationTotals,
  monthlyRepaymentPerPerson,
  openCommunityClaimsRemainingTotal,
} from "@/lib/open-community-claims";

function MariusMonthlyScenarios({
  claim,
  rates,
}: {
  claim: OpenCommunityClaimBalance;
  rates: FxRates;
}) {
  if (claim.id !== "marius-voorland" || claim.amountEur == null || claim.settled) {
    return null;
  }
  const { totalInterest, totalPayment } = mariusAmortizationTotals(
    claim.amountEur,
    MARIUS_REPAYMENT_MONTHS,
  );
  const interestPct = Math.round(MARIUS_ANNUAL_INTEREST_RATE * 100);
  return (
    <div className="mt-1 space-y-1 text-[11px] leading-relaxed text-[#6b1a12]/80">
      <p>
        Hoofdsom {money(claim.amountEur, "EUR")} (≈ {money(claim.amountEur * rates.eurUsd)}) · rente ({interestPct}%){" "}
        {money(totalInterest, "EUR")} (≈ {money(totalInterest * rates.eurUsd)}) · totaal {money(totalPayment, "EUR")} (≈ {money(totalPayment * rates.eurUsd)}) ·{" "}
        {MARIUS_REPAYMENT_MONTHS} mnd
      </p>
      <ul className="space-y-0.5">
        {MARIUS_INVESTOR_SCENARIOS.map((n) => {
          const m = monthlyRepaymentPerPerson(
            claim.amountEur!,
            claim.amountUsd,
            n,
            MARIUS_REPAYMENT_MONTHS,
          );
          return (
            <li key={n}>
              {n} investeerders: {money(m.eur, "EUR")}/pp/mnd ≈ {money(m.usd)}
              /pp/mnd
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function claimRemainingEur(claim: OpenCommunityClaimBalance, rates: FxRates) {
  const displayEur = claimDisplayEur(claim);
  if (displayEur != null) {
    if (!(claim.amountUsd > 0)) return displayEur;
    return Math.round((claim.remainingUsd / claim.amountUsd) * displayEur * 100) / 100;
  }
  return usdToEur(claim.remainingUsd, rates);
}

function ClaimRow({
  claim,
  rates,
}: {
  claim: OpenCommunityClaimBalance;
  rates: FxRates;
}) {
  const progress =
    claim.amountUsd > 0
      ? Math.min(100, Math.round((claim.paidUsd / claim.amountUsd) * 100))
      : 100;
  const remainingEur = claimRemainingEur(claim, rates);
  const remainingLabel =
    remainingEur == null
      ? money(claim.remainingUsd)
      : `${money(remainingEur, "EUR")} (≈ ${money(claim.remainingUsd)})`;

  return (
    <li className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span
          className={
            claim.settled
              ? "text-muted-foreground line-through"
              : "text-foreground/90"
          }
        >
          {claim.label}
        </span>
        <span
          className={
            claim.settled
              ? "shrink-0 font-medium text-[var(--canopy)]"
              : "shrink-0 font-medium text-[#8f1d14]"
          }
        >
          {claim.settled ? "Afbetaald" : remainingLabel}
        </span>
      </div>
      {!claim.settled && (claim.detail || claim.id === "marius-voorland") ? (
        <MeerLezen className="text-[11px] leading-relaxed text-[#6b1a12]/80">
          {claim.detail ? <p>{claim.detail}</p> : null}
          <MariusMonthlyScenarios claim={claim} rates={rates} />
        </MeerLezen>
      ) : null}
      {claim.paidUsd > 0 && !claim.settled ? (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-[#b42318]/15">
            <div
              className="h-full rounded-full bg-[var(--canopy)] transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-[11px] text-[#6b1a12]/75">
            {usdAsEuroThenUsd(claim.paidUsd, rates)} van {usdAsEuroThenUsd(claim.amountUsd, rates)} afgelost
          </p>
        </div>
      ) : null}
    </li>
  );
}

/** Dashboard callout: open claims visible to every signed-in member. */
export function OpenClaimsAlert({
  balances,
  rates,
}: {
  balances: OpenCommunityClaimBalance[];
  rates: FxRates;
}) {
  const remaining = openCommunityClaimsRemainingTotal(balances);
  const original = balances.reduce((sum, c) => sum + c.amountUsd, 0);
  const paidTotal = Math.max(0, original - remaining);
  const remainingEur = usdToEur(remaining, rates);
  const originalEur = usdToEur(original, rates);
  const paidEur = usdToEur(paidTotal, rates);
  const expliciet = balances.filter((c) => c.group === "expliciet");
  const overleg = balances.filter((c) => c.group === "overleg");
  const allSettled = remaining <= 0.009;

  if (allSettled) {
    return (
      <section
        aria-labelledby="open-claims-heading"
        className="mb-8 rounded-2xl border border-[var(--canopy)]/35 bg-[color-mix(in_oklab,var(--canopy)_8%,var(--background))] p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--canopy)]">
              Afgewikkeld
            </p>
            <h2
              id="open-claims-heading"
              className="font-heading mt-1 text-xl font-semibold text-[var(--canopy)] md:text-2xl"
            >
              Openstaande community-gelden
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Alle bekende openstaande community-gelden zijn via het kasboek
              afbetaald.
            </p>
          </div>
          <div className="rounded-xl border border-[var(--canopy)]/30 bg-[var(--canopy)]/10 px-4 py-3 text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--canopy)]">
              Nog open
            </p>
            <p className="font-heading mt-1 text-2xl font-semibold text-[var(--canopy)] md:text-3xl">
              {money(0, "EUR")}
            </p>
            <p className="mt-1 text-xs text-[var(--canopy)]">
              ≈ {money(0)} live
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="open-claims-heading"
      className="mb-8 rounded-2xl border-2 border-[#b42318]/45 bg-[color-mix(in_oklab,#b42318_8%,var(--background))] p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#b42318]">
            Openstaand — besluit nodig
          </p>
          <h2
            id="open-claims-heading"
            className="font-heading mt-1 text-xl font-semibold text-[#8f1d14] md:text-2xl"
          >
            Openstaande community-gelden
          </h2>
          <MeerLezen className="mt-2 max-w-3xl text-sm leading-relaxed text-[#6b1a12]/90">
            <p>
              Dit zijn investeringen door uitstappende deelnemers én uitgaven
              door individuele investeerders die (nog) niet via de community-kas
              zijn verrekend. Afbetalingen boek je in het{" "}
              <Link
                href="/kasboek"
                className="font-medium underline underline-offset-2"
              >
                kasboek
              </Link>{" "}
              onder “Openstaande community-gelden” — na goedkeuring daalt dit
              rode totaal.
            </p>
          </MeerLezen>
        </div>
        <div className="rounded-xl border border-[#b42318]/35 bg-[#b42318]/10 px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-[#b42318]">
            Totaal open
          </p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[#8f1d14] md:text-3xl">
            {remainingEur == null ? money(remaining) : money(remainingEur, "EUR")}
            </p>
            <p className="mt-1 text-xs text-[#6b1a12]/80">≈ {money(remaining)} live</p>
          {paidTotal > 0 ? (
            <p className="mt-1 text-xs text-[#6b1a12]/80">
              {paidEur == null ? money(paidTotal) : money(paidEur, "EUR")} afgelost van{" "}
              {originalEur == null ? money(original) : money(originalEur, "EUR")}
              {" "}(≈ {money(paidTotal)} van {money(original)})
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-sm font-semibold text-[#8f1d14]">Expliciet open</h3>
          <ul className="mt-2 space-y-2.5">
            {expliciet.map((c) => (
              <ClaimRow key={c.id} claim={c} rates={rates} />
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#8f1d14]">
            Open overleg (nader te bepalen)
          </h3>
          <ul className="mt-2 space-y-2.5">
            {overleg.map((c) => (
              <ClaimRow key={c.id} claim={c} rates={rates} />
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-4 border-t border-[#b42318]/25 pt-3 text-xs text-[#6b1a12]/85">
        Goedgekeurde afbetalingen in het kasboek verlagen dit overzicht
        automatisch.
      </p>
    </section>
  );
}
