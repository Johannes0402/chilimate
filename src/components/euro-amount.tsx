import { eurToUsd, money, type FxRates } from "@/lib/format";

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
