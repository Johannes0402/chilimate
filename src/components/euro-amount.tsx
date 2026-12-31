import { eurToUsd, money, usdToEur, type FxRates } from "@/lib/format";

export function EuroAmount({
  eur,
  rates,
  className,
}: {
  eur: number;
  rates: FxRates;
  className?: string;
}) {
  const usd = eurToUsd(eur, rates);
  return (
    <span className={className}>
      <span>{money(eur, "EUR")}</span>
      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
        ≈ {money(usd)} live
      </span>
    </span>
  );
}

/** Toont een dollarbedrag eerst in euro, met de dollar ernaast ter referentie. */
export function UsdAmount({
  usd,
  rates,
  className,
}: {
  usd: number | string;
  rates: FxRates;
  className?: string;
}) {
  const eur = usdToEur(usd, rates);
  return (
    <span className={className}>
      <span>{eur == null ? "—" : money(eur, "EUR")}</span>
      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
        ≈ {money(usd)} live
      </span>
    </span>
  );
}
