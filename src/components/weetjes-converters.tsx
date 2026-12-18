"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MANZANA_M2,
  VARA_CUADRADA_M2,
  m2ToManzanas,
  m2ToVarasCuadradas,
} from "@/lib/land-measures";
import type { FxRates } from "@/lib/format";

function parseAmount(value: string) {
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatArea(value: number, digits = 2) {
  return new Intl.NumberFormat("nl-NL", {
    maximumFractionDigits: digits,
  }).format(value);
}

export function CurrencyConverter({ rates }: { rates: FxRates }) {
  const [amount, setAmount] = useState("100");
  const [currency, setCurrency] = useState<"EUR" | "USD" | "NIO">("EUR");
  const parsed = parseAmount(amount);

  const converted = useMemo(() => {
    const usd =
      currency === "USD"
        ? parsed
        : currency === "EUR"
          ? parsed * rates.eurUsd
          : rates.nioPerUsd > 0
            ? parsed / rates.nioPerUsd
            : 0;
    return {
      eur: rates.eurUsd > 0 ? usd / rates.eurUsd : 0,
      usd,
      nio: usd * rates.nioPerUsd,
    };
  }, [currency, parsed, rates.eurUsd, rates.nioPerUsd]);

  return (
    <div className="mt-4 grid gap-3 md:grid-cols-[1fr_10rem]">
      <div className="space-y-2">
        <Label htmlFor="fx-amount">Bedrag</Label>
        <Input
          id="fx-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="fx-currency">Valuta</Label>
        <select
          id="fx-currency"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={currency}
          onChange={(e) => setCurrency(e.target.value as "EUR" | "USD" | "NIO")}
        >
          <option value="EUR">Euro</option>
          <option value="USD">Dollar</option>
          <option value="NIO">Córdoba</option>
        </select>
      </div>
      <div className="grid gap-2 md:col-span-2 sm:grid-cols-3">
        <Result label="Euro" value={formatMoney(converted.eur, "EUR")} />
        <Result label="Dollar" value={formatMoney(converted.usd, "USD")} />
        <Result label="Córdoba" value={formatMoney(converted.nio, "NIO")} />
      </div>
    </div>
  );
}

export function LandConverter() {
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState<"manzana" | "m2" | "v2">("manzana");
  const parsed = parseAmount(amount);
  const m2 =
    unit === "m2"
      ? parsed
      : unit === "manzana"
        ? parsed * MANZANA_M2
        : parsed * VARA_CUADRADA_M2;

  return (
    <div className="mt-4 grid gap-3 md:grid-cols-[1fr_12rem]">
      <div className="space-y-2">
        <Label htmlFor="land-amount">Oppervlakte</Label>
        <Input
          id="land-amount"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="land-unit">Eenheid</Label>
        <select
          id="land-unit"
          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          value={unit}
          onChange={(e) => setUnit(e.target.value as "manzana" | "m2" | "v2")}
        >
          <option value="manzana">Manzana</option>
          <option value="m2">Vierkante meter</option>
          <option value="v2">Vara cuadrada (v²)</option>
        </select>
      </div>
      <div className="grid gap-2 md:col-span-2 sm:grid-cols-3">
        <Result label="Manzana" value={formatArea(m2ToManzanas(m2), 4)} />
        <Result label="Vierkante meter" value={`${formatArea(m2)} m²`} />
        <Result label="Vara cuadrada" value={`${formatArea(m2ToVarasCuadradas(m2))} v²`} />
      </div>
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-background/70 px-3 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-medium">{value}</p>
    </div>
  );
}
