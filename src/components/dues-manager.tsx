"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DueStatusBadge } from "@/components/due-status-badge";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { eurToUsd, money, type FxRates } from "@/lib/format";
import type { DueStatus, SessionUser } from "@/lib/types";

const MONTHS = [
  "jan", "feb", "mrt", "apr", "mei", "jun",
  "jul", "aug", "sep", "okt", "nov", "dec",
];

function eurUsdHint(annualDueEur: number, annualDueUsd: number, fx: FxRates) {
  const src = fx.source === "live" ? "live koers" : "laatste bekende koers";
  return `${money(annualDueEur, "EUR")} ≈ ${money(annualDueUsd)} (${src}${
    fx.asOf ? `, ${new Date(fx.asOf).toLocaleString("nl-NL")}` : ""
  })`;
}

export function DuesManager({
  user,
  year,
  annualDueEur,
  monthlyDueEur,
  annualDueUsd,
  monthlyDueUsd,
  fx,
  status,
  investors,
}: {
  user: SessionUser;
  year: number;
  annualDueEur: number;
  monthlyDueEur: number;
  annualDueUsd: number;
  monthlyDueUsd: number;
  fx: FxRates;
  status: DueStatus[];
  investors: Array<{ id: string; display_name: string }>;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [investorId, setInvestorId] = useState(investors[0]?.id ?? "");
  const [mode, setMode] = useState<"month" | "year" | "custom">("month");
  const [month, setMonth] = useState("jan");
  const [amount, setAmount] = useState(
    String(Math.round((annualDueEur / 12) * 100) / 100),
  );
  const [paidOn, setPaidOn] = useState(`${year}-01-01`);

  useEffect(() => {
    setPaidOn(`${year}-01-01`);
  }, [year]);

  const totals = useMemo(() => {
    const paid = status.reduce((s, d) => s + d.paid_eur, 0);
    const due = status.reduce((s, d) => s + d.remaining_eur, 0);
    return { paid, due };
  }, [status]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (user.role !== "admin") return;
    setLoading(true);
    const result = await apiRequest<{ error?: string }>("/api/dues", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        investor_id: investorId,
        year,
        mode,
        amount_eur: mode === "custom" ? Number(amount) : undefined,
        period_label: mode === "month" ? month : mode === "year" ? "jaar" : "custom",
        paid_on: paidOn,
      }),
    });
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt");
      return;
    }
    toast.success("Bijdrage geregistreerd en bij kasstand opgeteld");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Jaardoel / persoon</p>
          <p className="font-heading mt-1 text-2xl font-semibold">
            {money(annualDueEur, "EUR")}
          </p>
          <Hint>
            Of {money(monthlyDueEur, "EUR")} per maand. Live USD: ≈ {money(annualDueUsd)} /
            ≈ {money(monthlyDueUsd)}.
          </Hint>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Ontvangen {year}</p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[var(--canopy)]">
            {money(totals.paid, "EUR")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">≈ {money(eurToUsd(totals.paid, fx))} live</p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Nog due {year}</p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[#b42318]">
            {money(totals.due, "EUR")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">≈ {money(eurToUsd(totals.due, fx))} live</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {eurUsdHint(annualDueEur, annualDueUsd, fx)}. USD-equivalenten worden bij elke
        pagina-load herberekend.
      </p>

      <section className="rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
        <h2 className="font-heading text-xl font-semibold">Status per investeerder</h2>
        <Hint>
          Balk toont voortgang richting {money(annualDueEur, "EUR")}. “Due” = nog niets of
          rest-open voor dit kalenderjaar.
        </Hint>

        <div className="mt-4 space-y-3 md:hidden">
          {status.map((d) => {
            const pct = Math.min(100, (d.paid_eur / d.annual_due_eur) * 100);
            return (
              <article key={d.investor_id} className="rounded-xl border bg-background/70 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{d.display_name}</p>
                  <DueStatusBadge status={d.status} />
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full rounded-full ${
                      d.status === "betaald"
                        ? "bg-[var(--canopy)]"
                        : d.status === "deels"
                          ? "bg-[#c9844c]"
                          : "bg-[#b42318]/40"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  ~{d.months_covered.toFixed(1)} / 12 maanden
                </p>
                <div className="mt-2 flex justify-between gap-3 text-sm">
                  <span>
                    Betaald {money(d.paid_eur, "EUR")}
                    <span className="block text-xs text-muted-foreground">
                      ≈ {money(d.paid_usd)}
                    </span>
                  </span>
                  <span className="text-right">
                    Due {money(d.remaining_eur, "EUR")}
                    <span className="block text-xs text-muted-foreground">
                      ≈ {money(d.remaining_usd)}
                    </span>
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-4 hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Investeerder</TableHead>
                <TableHead>Voortgang</TableHead>
                <TableHead>Betaald</TableHead>
                <TableHead>Nog due</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {status.map((d) => {
                const pct = Math.min(100, (d.paid_eur / d.annual_due_eur) * 100);
                return (
                  <TableRow key={d.investor_id}>
                    <TableCell className="font-medium">{d.display_name}</TableCell>
                    <TableCell className="min-w-[140px]">
                      <div className="h-2 overflow-hidden rounded-full bg-secondary">
                        <div
                          className={`h-full rounded-full ${
                            d.status === "betaald"
                              ? "bg-[var(--canopy)]"
                              : d.status === "deels"
                                ? "bg-[#c9844c]"
                                : "bg-[#b42318]/40"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        ~{d.months_covered.toFixed(1)} / 12 maanden
                      </p>
                    </TableCell>
                    <TableCell>
                      <span>{money(d.paid_eur, "EUR")}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        ≈ {money(d.paid_usd)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span>{money(d.remaining_eur, "EUR")}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        ≈ {money(d.remaining_usd)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <DueStatusBadge status={d.status} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {user.role === "admin" ? (
        <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Betaling registreren</h2>
          <Hint>
            Kies maandbijdrage (~{money(monthlyDueEur, "EUR")}) of hele jaarbijdrage (
            {money(annualDueEur, "EUR")}). Alleen admins kunnen boeken; USD wordt live
            omgerekend bij boeken.
          </Hint>
          <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Investeerder</Label>
              <Select value={investorId} onValueChange={setInvestorId}>
                <SelectTrigger className="h-11 md:h-8">
                  <SelectValue placeholder="Kies…" />
                </SelectTrigger>
                <SelectContent>
                  {investors.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={mode}
                onValueChange={(v) => {
                  const m = v as "month" | "year" | "custom";
                  setMode(m);
                  if (m === "month") {
                    setAmount(String(Math.round(monthlyDueEur * 100) / 100));
                  }
                  if (m === "year") setAmount(String(annualDueEur));
                }}
              >
                <SelectTrigger className="h-11 md:h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">1 maand</SelectItem>
                  <SelectItem value="year">Heel jaar</SelectItem>
                  <SelectItem value="custom">Afwijkend bedrag</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {mode === "month" ? (
              <div className="space-y-2">
                <Label>Maand</Label>
                <Select value={month} onValueChange={setMonth}>
                  <SelectTrigger className="h-11 md:h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m} {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label>Betaaldatum</Label>
              <Input
                type="date"
                className="h-11 text-base md:h-8 md:text-sm"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            </div>
            {mode === "custom" ? (
              <div className="space-y-2">
                <Label>Bedrag (EUR)</Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  className="h-11 text-base md:h-8 md:text-sm"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Bedrag</Label>
                <p className="rounded-md border bg-secondary/40 px-3 py-2.5 text-sm md:py-2">
                  {mode === "year"
                    ? money(annualDueEur, "EUR")
                    : money(monthlyDueEur, "EUR")}
                </p>
              </div>
            )}
            <div className="md:col-span-2">
              <Button
                type="submit"
                className="h-12 w-full text-base md:h-9 md:w-auto md:text-sm"
                disabled={loading || !investorId}
              >
                {loading ? "Bezig…" : "Registreren"}
              </Button>
            </div>
          </form>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          Je kunt de status zien. Een admin boekt betalingen zodra ze binnen zijn.
        </p>
      )}
    </div>
  );
}
