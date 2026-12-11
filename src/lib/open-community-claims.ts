/** Open community claims (not in kasboek). Marius-lening is excluded (gedekt). */
export type OpenCommunityClaim = {
  label: string;
  amountUsd: number;
  group: "expliciet" | "overleg";
};

export const OPEN_COMMUNITY_CLAIMS: OpenCommunityClaim[] = [
  {
    label: "Terugbetaling Pieter + Duco",
    amountUsd: 6000,
    group: "expliciet",
  },
  {
    label: "Aanschaf bos achter Tom",
    amountUsd: 2000,
    group: "expliciet",
  },
  {
    label: "Land Erlin roundabout (deel Tom)",
    amountUsd: 800,
    group: "expliciet",
  },
  {
    label: "Land Erlin roundabout (deel Michel)",
    amountUsd: 800,
    group: "expliciet",
  },
  {
    label: "Extra grond achter Veer + Niels (Niels)",
    amountUsd: 1400,
    group: "overleg",
  },
  {
    label: "Extra grond achter Veer + Niels (Veer)",
    amountUsd: 1300,
    group: "overleg",
  },
  {
    label: "Extra grond achter Veer + Niels (Tom)",
    amountUsd: 300,
    group: "overleg",
  },
  {
    label: "Extra grond Tom + Michel (deel Tom)",
    amountUsd: 2000,
    group: "overleg",
  },
  {
    label: "Extra grond Tom + Michel (deel Michel)",
    amountUsd: 2000,
    group: "overleg",
  },
];

export function openCommunityClaimsTotalUsd() {
  return OPEN_COMMUNITY_CLAIMS.reduce((sum, c) => sum + c.amountUsd, 0);
}
