/** Open community claims (not in baseline kasstand). */
export type OpenCommunityClaim = {
  id: string;
  label: string;
  /** Canonical amount in USD (or EUR×FX when amountEur is set). */
  amountUsd: number;
  /** When set, amountUsd is derived live from this EUR amount × FX. */
  amountEur?: number;
  group: "expliciet" | "overleg";
  /** Extra context under the label on the dashboard. */
  detail?: string;
};

export type OpenCommunityClaimBalance = OpenCommunityClaim & {
  paidUsd: number;
  remainingUsd: number;
  settled: boolean;
};

export const OPEN_COMMUNITY_CLAIMS: OpenCommunityClaim[] = [
  {
    id: "pieter-duco-duco",
    label: "Terugbetaling Duco",
    amountUsd: 5000,
    group: "expliciet",
    detail: "Deel van de gezamenlijke terugbetaling aan Duco en Pieter.",
  },
  {
    id: "pieter-duco-pieter",
    label: "Terugbetaling Pieter",
    amountUsd: 2000,
    group: "expliciet",
    detail: "Deel van de gezamenlijke terugbetaling aan Duco en Pieter.",
  },
  {
    id: "pieter-duco-retour-tom",
    label: "Retour Tom (Pieter + Duco)",
    amountUsd: 6000,
    group: "expliciet",
    detail:
      "Afgelost door Tom. Pieter en Duco retour Tom? Uit te zoeken tegenover de splitsing tussen Pieter en Duco.",
  },
  {
    id: "erlin-tom",
    label: "Land Erlin roundabout (deel Tom)",
    amountUsd: 1050,
    group: "expliciet",
  },
  {
    id: "erlin-michel",
    label: "Land Erlin roundabout (deel Michel)",
    amountUsd: 1050,
    group: "expliciet",
  },
  {
    id: "marius-voorland",
    label: "Lening Marius voorland",
    amountUsd: 0,
    amountEur: 13_800,
    group: "expliciet",
    detail:
      "Aflossing vanaf 01-01-2027 door alle investeerders, binnen 24 maanden terugbetaald, inclusief 3% rente over het openstaande bedrag. Niet te compenseren met openstaande bedragen.",
  },
  {
    id: "extra-grond-niels",
    label: "Extra grond achter Veer + Niels (Niels)",
    amountUsd: 1400,
    group: "overleg",
  },
  {
    id: "extra-grond-veer",
    label: "Extra grond achter Veer + Niels (Veer)",
    amountUsd: 1300,
    group: "overleg",
  },
  {
    id: "extra-grond-tom-vn",
    label: "Extra grond achter Veer + Niels (Tom)",
    amountUsd: 300,
    group: "overleg",
  },
  {
    id: "extra-grond-tom-michel-tom",
    label: "Extra grond Bos Tom + Michel (deel Tom)",
    amountUsd: 3500,
    group: "overleg",
  },
  {
    id: "extra-grond-tom-michel-michel",
    label: "Extra grond Bos Tom + Michel (deel Michel)",
    amountUsd: 3500,
    group: "overleg",
  },
];

export const CLAIM_REPAYMENT_CATEGORY = "Afbetaling openstaande community-gelden";

/** Marius loan: 24 months, show pp/month for these headcounts. */
export const MARIUS_REPAYMENT_MONTHS = 24;
export const MARIUS_INVESTOR_SCENARIOS = [4, 5, 6] as const;
export const MARIUS_ANNUAL_INTEREST_RATE = 0.03;

/**
 * Equal principal + monthly interest on outstanding (3%/yr).
 * Returns totals used for equalized per-person inleg.
 */
export function mariusAmortizationTotals(
  principalEur: number,
  months = MARIUS_REPAYMENT_MONTHS,
  annualRate = MARIUS_ANNUAL_INTEREST_RATE,
) {
  const monthlyRate = annualRate / 12;
  const principalPayment = principalEur / months;
  let bal = principalEur;
  let totalInterest = 0;
  let totalPayment = 0;
  for (let m = 1; m <= months; m++) {
    const interest = Math.round(bal * monthlyRate * 100) / 100;
    const principal =
      m === months
        ? Math.round(bal * 100) / 100
        : Math.round(principalPayment * 100) / 100;
    totalInterest += interest;
    totalPayment += principal + interest;
    bal = Math.max(0, Math.round((bal - principal) * 100) / 100);
  }
  return {
    totalInterest: Math.round(totalInterest * 100) / 100,
    totalPayment: Math.round(totalPayment * 100) / 100,
  };
}

/** Equal monthly inleg pp from total-to-pay (principal + interest). */
export function monthlyRepaymentPerPerson(
  amountEur: number,
  amountUsd: number,
  investors: number,
  months = MARIUS_REPAYMENT_MONTHS,
) {
  const { totalPayment } = mariusAmortizationTotals(amountEur, months);
  const fx = amountEur > 0 ? amountUsd / amountEur : 1;
  const totalUsd = Math.round(totalPayment * fx * 100) / 100;
  const denom = months * investors;
  return {
    eur: Math.round((totalPayment / denom) * 100) / 100,
    usd: Math.round((totalUsd / denom) * 100) / 100,
    totalPaymentEur: totalPayment,
    totalPaymentUsd: totalUsd,
  };
}

export function openCommunityClaimById(id: string) {
  return OPEN_COMMUNITY_CLAIMS.find((c) => c.id === id) ?? null;
}

export function claimAmountUsd(
  claim: OpenCommunityClaim,
  eurUsd = 1.1,
): number {
  if (claim.amountEur != null) {
    const eur =
      claim.id === "marius-voorland"
        ? mariusAmortizationTotals(claim.amountEur).totalPayment
        : claim.amountEur;
    return Math.round(eur * eurUsd * 100) / 100;
  }
  return claim.amountUsd;
}

/** Display EUR for a claim (Marius = hoofdsom + 3% rente). */
export function claimDisplayEur(claim: OpenCommunityClaim): number | null {
  if (claim.amountEur == null) return null;
  if (claim.id === "marius-voorland") {
    return mariusAmortizationTotals(claim.amountEur).totalPayment;
  }
  return claim.amountEur;
}

export function openCommunityClaimsTotalUsd(eurUsd = 1.1) {
  return OPEN_COMMUNITY_CLAIMS.reduce(
    (sum, c) => sum + claimAmountUsd(c, eurUsd),
    0,
  );
}

/** Apply approved (and optionally pending) repayments from the kasboek. */
export function openCommunityClaimBalances(
  paidByClaimId: Record<string, number> = {},
  eurUsd = 1.1,
): OpenCommunityClaimBalance[] {
  return OPEN_COMMUNITY_CLAIMS.map((claim) => {
    const amountUsd = claimAmountUsd(claim, eurUsd);
    const paidUsd = Math.max(0, Number(paidByClaimId[claim.id] ?? 0) || 0);
    const remainingUsd = Math.max(
      0,
      Math.round((amountUsd - paidUsd) * 100) / 100,
    );
    return {
      ...claim,
      amountUsd,
      paidUsd: Math.round(paidUsd * 100) / 100,
      remainingUsd,
      settled: remainingUsd <= 0.009,
    };
  });
}

export function openCommunityClaimsRemainingTotal(
  balances: OpenCommunityClaimBalance[],
) {
  return balances.reduce((sum, c) => sum + c.remainingUsd, 0);
}
