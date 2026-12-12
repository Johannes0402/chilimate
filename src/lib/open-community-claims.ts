/** Open community claims (not in baseline kasstand). Marius-lening is excluded (gedekt). */
export type OpenCommunityClaim = {
  id: string;
  label: string;
  amountUsd: number;
  group: "expliciet" | "overleg";
};

export type OpenCommunityClaimBalance = OpenCommunityClaim & {
  paidUsd: number;
  remainingUsd: number;
  settled: boolean;
};

export const OPEN_COMMUNITY_CLAIMS: OpenCommunityClaim[] = [
  {
    id: "pieter-duco",
    label: "Terugbetaling Pieter + Duco",
    amountUsd: 6000,
    group: "expliciet",
  },
  {
    id: "bos-achter-tom",
    label: "Aanschaf bos achter Tom",
    amountUsd: 2000,
    group: "overleg",
  },
  {
    id: "erlin-tom",
    label: "Land Erlin roundabout (deel Tom)",
    amountUsd: 800,
    group: "overleg",
  },
  {
    id: "erlin-michel",
    label: "Land Erlin roundabout (deel Michel)",
    amountUsd: 800,
    group: "overleg",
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
    amountUsd: 2000,
    group: "overleg",
  },
  {
    id: "extra-grond-tom-michel-michel",
    label: "Extra grond Bos Tom + Michel (deel Michel)",
    amountUsd: 2000,
    group: "overleg",
  },
];

export const CLAIM_REPAYMENT_CATEGORY = "Afbetaling openstaande community-gelden";

export function openCommunityClaimById(id: string) {
  return OPEN_COMMUNITY_CLAIMS.find((c) => c.id === id) ?? null;
}

export function openCommunityClaimsTotalUsd() {
  return OPEN_COMMUNITY_CLAIMS.reduce((sum, c) => sum + c.amountUsd, 0);
}

/** Apply approved (and optionally pending) repayments from the kasboek. */
export function openCommunityClaimBalances(
  paidByClaimId: Record<string, number> = {},
): OpenCommunityClaimBalance[] {
  return OPEN_COMMUNITY_CLAIMS.map((claim) => {
    const paidUsd = Math.max(0, Number(paidByClaimId[claim.id] ?? 0) || 0);
    const remainingUsd = Math.max(0, Math.round((claim.amountUsd - paidUsd) * 100) / 100);
    return {
      ...claim,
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
