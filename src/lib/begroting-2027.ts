export type BegrotingAmount = {
  min: number;
  max: number;
  /** Shown after the amount, for example "/ maand". */
  suffix?: string;
};

export type BegrotingLine = {
  label: string;
  amount: BegrotingAmount;
  estimate?: boolean;
  note?: string;
};

export type BegrotingSection = {
  title: string;
  intro: string;
  lines: BegrotingLine[];
  totalLabel: string;
  total: BegrotingAmount;
  indication?: string;
  notes: string[];
  question?: string;
};

function exact(value: number, suffix?: string): BegrotingAmount {
  return { min: value, max: value, suffix };
}

function range(min: number, max: number, suffix?: string): BegrotingAmount {
  return { min, max, suffix };
}

export const BEGROTING_2027_SECTIONS: BegrotingSection[] = [
  {
    title: "Aanleg water – basis",
    intro:
      "Basisvoorziening watertank, leidingen en pomp tot het hoogste punt (watertoren).",
    lines: [
      { label: "1 watertank 2500 liter", amount: exact(375) },
      { label: "150 meter waterleiding (25 × 6 m à € 4)", amount: exact(100) },
      { label: "Diverse koppelstukken + klein materiaal", amount: exact(30) },
      { label: "Vlotter voor in de watertank", amount: exact(30) },
      {
        label: "Pomp voor omhoog brengen water (voorland)",
        amount: exact(150),
        note: "Pomp vereist elektra-aansluiting.",
      },
      { label: "Stellage +2 meter voor voldoende hoogte", amount: exact(200) },
    ],
    totalLabel: "Totaal aanleg water basis",
    total: exact(885),
    indication: "Budgetindicatie ~ € 1.000",
    notes: [
      "Vanaf het hoogste punt (watertoren) dient er een leiding gelegd te worden naar alle verbruikers.",
    ],
    question: "Zijn de leidingen vanaf de watertoren community- of privékosten?",
  },
  {
    title: "Aanleg elektra – basis",
    intro:
      "Aansluiting bij het elektriciteitsbedrijf, kabel van voorland naar Rancho en verdeelkast.",
    lines: [
      {
        label: "Aansluiting regelen bij elektriciteitsbedrijf (3×40A, 220V)",
        amount: range(500, 900),
        estimate: true,
        note: "Geschat – lokale offerte nodig.",
      },
      {
        label: "Aansluitkast voorland (tbv nutsvoorzieningen)",
        amount: range(250, 500),
        estimate: true,
        note: "Geschat – outdoor IP-kast + materiaal.",
      },
      { label: "Kabel van voorland naar Rancho", amount: exact(3500) },
      {
        label: "Verdeelkast tbv Rancho + alle woningen + bemetering",
        amount: exact(250),
      },
    ],
    totalLabel: "Totaal aanleg elektra basis",
    total: range(4500, 5150),
    indication: "Budgetindicatie ~ € 5.000",
    notes: [
      "Bekend € 3.750 (kabel + verdeelkast) plus de geschatte aansluiting en aansluitkast.",
      "Vanaf de verdeelkast in de Rancho dienen er kabels + hoofdzekeringen aangelegd te worden naar alle woningen.",
      "Exacte lokale prijzen op Ometepe (Disnorte-Dissur/ENATREL) zijn online beperkt beschikbaar. De schattingen zijn gebaseerd op vergelijkbare aansluitingen in de regio en typische materiaalkosten. Lokale offertes zijn aanbevolen. Bij nieuwe netwerken kan een bijdrage aan infrastructuur gevraagd worden.",
    ],
    question: "Zijn de kabels vanaf de verdeelkast community- of privékosten?",
  },
  {
    title: "Realiseren keuken Rancho",
    intro: "Budget voor het realiseren van de keuken in de Rancho.",
    lines: [{ label: "Realiseren keuken Rancho", amount: exact(2500) }],
    totalLabel: "Totaal keuken Rancho",
    total: exact(2500),
    notes: [],
  },
  {
    title: "Onderhoud land (Dennis)",
    intro: "Maandelijks onderhoud van het land, exclusief maaien en groot snoeiwerk.",
    lines: [
      {
        label: "Maandelijkse kosten Dennis (exclusief maaien en groot snoeiwerk)",
        amount: range(150, 200, "/ maand"),
      },
      { label: "Per jaar (12 maanden)", amount: range(1800, 2400) },
      {
        label: "Onvoorziene onderhoudskosten (maaien + snoeien + herstel na noodweer)",
        amount: exact(2500),
      },
    ],
    totalLabel: "Totaal onderhoud en onvoorzien",
    total: range(4300, 4900),
    notes: [],
  },
];

export const BEGROTING_2027_SUMMARY = [
  { label: "Aanleg water basis (som items)", amount: exact(885) },
  { label: "Aanleg elektra basis (bekend + schattingen)", amount: range(4500, 5150) },
  { label: "Realiseren keuken Rancho", amount: exact(2500) },
  { label: "Onderhoud Dennis (jaarlijks)", amount: range(1800, 2400) },
  { label: "Onvoorziene onderhoudskosten", amount: exact(2500) },
] as const;

export const BEGROTING_2027_COST = range(12185, 13435);
export const BEGROTING_2027_INCOME = exact(14400);
export const BEGROTING_2027_BALANCE = range(965, 2215);

export const BEGROTING_2027_INCOME_NOTE =
  "€ 2.400 per investeerder per jaar (€ 200 per maand) × 6 investeerders = € 14.400. Dit is de verwachte totale inleg over het jaar bij 6 investeerders.";

export const BEGROTING_2027_BALANCE_NOTE =
  "Schattingen in de elektra-post zijn indicatief; het definitieve saldo hangt af van de werkelijke lokale offertes. Bij gebruik van de budgetbedragen (€ 1.000 water + € 5.000 elektra) blijft het saldo in dezelfde orde van grootte.";
