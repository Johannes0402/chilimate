"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  APP_CURRENCIES,
  CATEGORIES,
  categoryLabel,
  currencyLabel,
  formatDate,
  money,
  toUsd,
  usdAsEuroThenUsd,
  usdToEur,
  type AppCurrency,
  type FxRates,
} from "@/lib/format";
import {
  CLAIM_REPAYMENT_CATEGORY,
  MARIUS_ANNUAL_INTEREST_RATE,
  MARIUS_INVESTOR_SCENARIOS,
  MARIUS_REPAYMENT_MONTHS,
  claimDisplayEur,
  mariusAmortizationTotals,
  monthlyRepaymentPerPerson,
  openCommunityClaimById,
  type OpenCommunityClaimBalance,
} from "@/lib/open-community-claims";
import { prepareReceiptFile } from "@/lib/prepare-receipt";
import type { LedgerTransaction, SessionUser } from "@/lib/types";

const NONE_CLAIM = "__none__";

function hasReceipt(t: LedgerTransaction) {
  if (t.has_receipt === true || t.has_receipt === "t" || t.has_receipt === "true") {
    return true;
  }
  return Boolean(t.receipt_name);
}

function isRepayableAdvance(t: LedgerTransaction) {
  return (
    t.status === "approved" &&
    t.funding === "voorgeschoten" &&
    t.direction === "uit"
  );
}

function isDuesMirror(t: LedgerTransaction) {
  return t.category === "Jaarbijdrage" || t.description.includes("due:");
}

function canCorrect(user: SessionUser, t: LedgerTransaction) {
  if (isDuesMirror(t)) return false;
  return user.role === "admin" || t.created_by === user.id;
}

function needsOtherAdmin(user: SessionUser, t: LedgerTransaction) {
  return t.created_by === user.id || t.corrected_by === user.id;
}

function BookingAmount({
  amountUsd,
  fxRates,
  align = "right",
}: {
  amountUsd: string | number;
  fxRates: FxRates;
  align?: "right" | "left";
}) {
  const eur = usdToEur(amountUsd, fxRates);
  return (
    <div className={align === "right" ? "text-right" : undefined}>
      <p className="font-semibold">{eur == null ? "—" : money(eur, "EUR")}</p>
      <p className="text-xs font-normal text-muted-foreground">≈ {money(amountUsd)} live</p>
    </div>
  );
}

function StatusBadge({ t }: { t: LedgerTransaction }) {
  return (
    <div className="space-y-1">
      {t.status === "approved" ? (
        <Badge className="bg-[var(--canopy)] text-white">Goedgekeurd</Badge>
      ) : t.status === "pending" ? (
        <Badge className="bg-[#c9844c] text-white">Te keuren</Badge>
      ) : (
        <Badge variant="outline">Afgewezen</Badge>
      )}
      {t.status !== "pending" && t.approved_by_name ? (
        <p className="text-xs text-muted-foreground">
          {t.status === "approved" ? "Door" : "Afgewezen door"} {t.approved_by_name}
          {t.approved_at ? ` · ${formatDate(t.approved_at)}` : ""}
        </p>
      ) : null}
      {isRepayableAdvance(t) ? (
        t.reimbursed_at ? (
          <div className="space-y-0.5">
            <Badge className="bg-[var(--canopy)] text-white">Terugbetaald</Badge>
            <p className="text-xs text-muted-foreground">
              Afgevinkt
              {t.reimbursed_by_name ? ` door ${t.reimbursed_by_name}` : ""}
              {` · ${formatDate(t.reimbursed_at)}`}
            </p>
          </div>
        ) : (
          <Badge className="bg-[#b42318] text-white">Nog terug te betalen</Badge>
        )
      ) : null}
    </div>
  );
}

export function KasboekClient({
  user,
  transactions,
  fxRates,
  openClaims,
}: {
  user: SessionUser;
  transactions: LedgerTransaction[];
  fxRates: FxRates;
  openClaims: OpenCommunityClaimBalance[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [filter, setFilter] = useState<
    "all" | "pending" | "approved" | "repay"
  >("all");
  const [loading, setLoading] = useState(false);
  const [currency, setCurrency] = useState<AppCurrency>("EUR");
  const [amountDraft, setAmountDraft] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [direction, setDirection] = useState<"in" | "uit">("uit");
  const [funding, setFunding] = useState<"kas" | "voorgeschoten">("kas");
  const [claimId, setClaimId] = useState<string>(NONE_CLAIM);
  const [description, setDescription] = useState("");
  const [receiptName, setReceiptName] = useState<string>("");
  const [showTips, setShowTips] = useState(false);
  const [dualInvestorAck, setDualInvestorAck] = useState(false);
  const [editing, setEditing] = useState<LedgerTransaction | null>(null);

  const selectedClaim =
    claimId !== NONE_CLAIM
      ? openClaims.find((c) => c.id === claimId) ?? null
      : null;
  const isClaimRepayment = Boolean(selectedClaim);

  const rows = useMemo(() => {
    if (filter === "all") return transactions;
    if (filter === "repay") {
      return transactions.filter(
        (t) => isRepayableAdvance(t) && !t.reimbursed_at,
      );
    }
    return transactions.filter((t) => t.status === filter);
  }, [filter, transactions]);

  const amountUsd = useMemo(() => {
    const amount = Number(amountDraft);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    return toUsd(amount, currency, fxRates);
  }, [amountDraft, currency, fxRates]);

  const needsDualInvestorAck = amountUsd != null && amountUsd > 200;

  useEffect(() => {
    if (!needsDualInvestorAck) setDualInvestorAck(false);
  }, [needsDualInvestorAck]);

  const amountEur = amountUsd == null ? null : usdToEur(amountUsd, fxRates);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const file = form.get("receipt");
    if (!(file instanceof File) || file.size === 0) {
      toast.error("Factuur of bon (PDF/foto) is verplicht.");
      return;
    }
    if (needsDualInvestorAck && !dualInvestorAck) {
      toast.error(
        "Bevestig dat betalingen boven $200 door 2 medeinvesteerders zijn goedgekeurd.",
      );
      return;
    }

    setLoading(true);
    let receipt: File;
    try {
      receipt = await prepareReceiptFile(file);
    } catch (error) {
      setLoading(false);
      toast.error(
        error instanceof Error ? error.message : "Bijlage verwerken mislukt.",
      );
      return;
    }

    const payload = new FormData();
    payload.set("amount", String(form.get("amount") ?? ""));
    payload.set("currency", currency);
    payload.set(
      "category",
      isClaimRepayment ? CLAIM_REPAYMENT_CATEGORY : category,
    );
    payload.set("description", description);
    payload.set("funding", funding);
    payload.set("direction", direction);
    payload.set("paid_by_name", String(form.get("paid_by_name") ?? ""));
    payload.set(
      "transaction_date",
      String(form.get("transaction_date") ?? ""),
    );
    if (selectedClaim) {
      payload.set("claim_id", selectedClaim.id);
    }
    if (needsDualInvestorAck) {
      payload.set("dual_investor_ack", "1");
    }
    payload.set("receipt", receipt, receipt.name);

    const result = await apiRequest<{ error?: string }>("/api/transactions", {
      method: "POST",
      body: payload,
    });
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }

    toast.success(
      selectedClaim
        ? "Afbetaling ingediend — na goedkeuring daalt het rode openstaande totaal"
        : "Ingediend — een andere admin moet goedkeuren",
    );
    formEl.reset();
    setReceiptName("");
    setAmountDraft("");
    setCurrency("EUR");
    setClaimId(NONE_CLAIM);
    setDescription("");
    setCategory(CATEGORIES[0]);
    setDirection("uit");
    setFunding("kas");
    setDualInvestorAck(false);
    router.refresh();
  }

  function selectClaim(next: string) {
    setClaimId(next);
    if (next === NONE_CLAIM) {
      if (category === CLAIM_REPAYMENT_CATEGORY) {
        setCategory(CATEGORIES[0]);
      }
      return;
    }
    const claim = openClaims.find((c) => c.id === next);
    if (!claim) return;
    setCategory(CLAIM_REPAYMENT_CATEGORY);
    setDirection("uit");
    setDescription((prev) =>
      prev.trim() ? prev : `Afbetaling: ${claim.label}`,
    );
  }

  async function review(id: string, status: "approved" | "rejected") {
    const result = await apiRequest<{ error?: string }>(`/api/transactions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(status === "approved" ? "Goedgekeurd" : "Afgewezen");
    router.refresh();
  }

  async function markReimbursed(id: string, reimbursed: boolean) {
    const result = await apiRequest<{ error?: string }>(`/api/transactions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reimbursed }),
    });
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(
      reimbursed
        ? "Terugbetaling afgevinkt"
        : "Weer open gezet als nog terug te betalen",
    );
    router.refresh();
  }

  function scrollToForm() {
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-8">
      <form
        ref={formRef}
        id="kasboek-boeking"
        onSubmit={submit}
        className="space-y-4 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="font-heading text-lg font-semibold">Nieuwe boeking</h2>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setShowTips((v) => !v)}
          >
            {showTips ? "Tips verbergen" : "Tips"}
          </Button>
        </div>

        <div className={showTips ? "block" : "hidden md:block"}>
          <Hint>
            Voeg altijd een factuur of bon toe (PDF of foto; iPhone HEIC wordt
            omgezet). Goedkeuren doet een andere admin. Euro is de hoofdvaluta.
            Dollar en córdoba worden met de live koers omgerekend. Kies bij Betaald uit ‘Voorgeschoten (privé)’ als iemand het
            zelf heeft betaald: na goedkeuring kan een admin dat bedrag
            terugboeken naar de rekening van degene die heeft voorgeschoten.
            Kies bij afbetaling van openstaande community-gelden die post
            hieronder — na goedkeuring daalt het rode veld op het dashboard.
          </Hint>
        </div>

        <div className="space-y-2 rounded-xl border border-[#b42318]/25 bg-[color-mix(in_oklab,#b42318_6%,var(--background))] p-3">
          <Label>Openstaande community-gelden</Label>
          <Select value={claimId} onValueChange={selectClaim}>
            <SelectTrigger className="h-11 md:h-8">
              <SelectValue placeholder="Geen — normale boeking" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_CLAIM}>Geen — normale boeking</SelectItem>
              {openClaims.map((c) => {
                const displayEur = claimDisplayEur(c);
                return (
                  <SelectItem key={c.id} value={c.id}>
                    {displayEur != null
                      ? `${c.label} · ${money(displayEur, "EUR")} (≈ ${money(c.remainingUsd)})`
                      : `${c.label} · nog ${usdAsEuroThenUsd(c.remainingUsd, fxRates)}`}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {openClaims.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Geen openstaande community-gelden meer.
            </p>
          ) : selectedClaim ? (
            <div className="space-y-1 text-xs text-[#6b1a12]/90">
              <p>
                Nog open:{" "}
                {(() => {
                  const displayEur = claimDisplayEur(selectedClaim);
                  if (displayEur != null) {
                    return `${money(displayEur, "EUR")} (≈ ${money(selectedClaim.remainingUsd)})`;
                  }
                  return `${usdAsEuroThenUsd(selectedClaim.remainingUsd, fxRates)} van ${usdAsEuroThenUsd(selectedClaim.amountUsd, fxRates)}`;
                })()}
                . Categorie wordt automatisch{" "}
                <span className="font-medium">{CLAIM_REPAYMENT_CATEGORY}</span>.
                {selectedClaim.detail ? ` ${selectedClaim.detail}` : ""} Pas na
                goedkeuring daalt het dashboard-totaal.
              </p>
              {selectedClaim.id === "marius-voorland" &&
              selectedClaim.amountEur != null
                ? (() => {
                    const totals = mariusAmortizationTotals(
                      selectedClaim.amountEur,
                      MARIUS_REPAYMENT_MONTHS,
                    );
                    const interestPct = Math.round(
                      MARIUS_ANNUAL_INTEREST_RATE * 100,
                    );
                    return (
                      <>
                        <p>
                          Hoofdsom {money(selectedClaim.amountEur, "EUR")} (≈ {money(selectedClaim.amountEur * fxRates.eurUsd)}) ·
                          rente ({interestPct}%){" "}
                          {money(totals.totalInterest, "EUR")} (≈ {money(totals.totalInterest * fxRates.eurUsd)}) · totaal{" "}
                          {money(totals.totalPayment, "EUR")} (≈ {money(totals.totalPayment * fxRates.eurUsd)}) ·{" "}
                          {MARIUS_REPAYMENT_MONTHS} mnd
                        </p>
                        {MARIUS_INVESTOR_SCENARIOS.map((n) => {
                          const m = monthlyRepaymentPerPerson(
                            selectedClaim.amountEur!,
                            selectedClaim.amountUsd,
                            n,
                            MARIUS_REPAYMENT_MONTHS,
                          );
                          return (
                            <p key={n}>
                              {n} investeerders: {money(m.eur, "EUR")}/pp/mnd ≈{" "}
                              {money(m.usd)}/pp/mnd
                            </p>
                          );
                        })}
                      </>
                    );
                  })()
                : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Optioneel: koppel deze boeking aan openstaande community-gelden.
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Bedrag</Label>
            <Input
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
              className="h-11 text-base md:h-8"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Valuta</Label>
            <Select
              value={currency}
              onValueChange={(v) => setCurrency(v as AppCurrency)}
            >
              <SelectTrigger className="h-11 md:h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APP_CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {currencyLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {currency === "NIO" ? (
              <p className="text-xs text-muted-foreground">
                Live: C${" "}
                {fxRates.nioPerUsd.toLocaleString("nl-NL", {
                  maximumFractionDigits: 4,
                })}{" "}
                = $1
                {fxRates.source === "fallback" ? " (laatst opgeslagen)" : ""}
              </p>
            ) : currency === "EUR" ? (
              <p className="text-xs text-muted-foreground">
                Live: €1 = $
                {fxRates.eurUsd.toLocaleString("nl-NL", {
                  maximumFractionDigits: 4,
                })}
                {fxRates.source === "fallback" ? " (laatst opgeslagen)" : ""}
              </p>
            ) : null}
            {amountEur != null && amountUsd != null ? (
              <p className="text-xs font-medium text-[var(--canopy)]">
                Wordt getoond als {money(amountEur, "EUR")} · ≈ {money(amountUsd)}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label>Datum</Label>
            <Input
              name="transaction_date"
              type="date"
              className="h-11 text-base md:h-8"
              defaultValue={new Date().toISOString().slice(0, 10)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Categorie</Label>
            <Select
              value={isClaimRepayment ? CLAIM_REPAYMENT_CATEGORY : category}
              onValueChange={(v) => {
                if (v === CLAIM_REPAYMENT_CATEGORY && claimId === NONE_CLAIM) {
                  setCategory(v);
                  return;
                }
                if (v !== CLAIM_REPAYMENT_CATEGORY) {
                  setClaimId(NONE_CLAIM);
                }
                setCategory(v);
              }}
              disabled={isClaimRepayment}
            >
              <SelectTrigger className="h-11 md:h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {categoryLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Richting</Label>
            <Select value={direction} onValueChange={(v) => setDirection(v as "in" | "uit")}>
              <SelectTrigger className="h-11 md:h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="uit">Uitgave</SelectItem>
                <SelectItem value="in">Inkomen / storting in kas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Betaald uit</Label>
            <Select
              value={funding}
              onValueChange={(v) => setFunding(v as "kas" | "voorgeschoten")}
            >
              <SelectTrigger className="h-11 md:h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="kas">Community-kas</SelectItem>
                <SelectItem value="voorgeschoten">Voorgeschoten (privé)</SelectItem>
              </SelectContent>
            </Select>
            {funding === "voorgeschoten" ? (
              <p className="text-xs leading-relaxed text-[#6b1a12]">
                Voorgeschoten (privé) betekent dat dit bedrag door iemand zelf
                is betaald. Na goedkeuring kan een admin de betaling
                terugboeken naar de rekening van degene die heeft voorgeschoten.
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Kies Voorgeschoten (privé) als iemand dit zelf heeft betaald.
                Dan kan een admin het later terugboeken naar de rekening van
                die persoon.
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Betaald door</Label>
            <Input
              name="paid_by_name"
              defaultValue={user.name}
              className="h-11 text-base md:h-8"
            />
          </div>
          <div className="space-y-2">
            <Label>Omschrijving</Label>
            <Textarea
              name="description"
              rows={2}
              placeholder="Kort wat / waarom"
              className="min-h-11 text-base md:text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        {needsDualInvestorAck ? (
          <label className="flex items-start gap-3 rounded-xl border border-[#c9844c]/45 bg-[#fff8f0] p-3 text-sm leading-relaxed">
            <input
              type="checkbox"
              className="mt-1 size-4 shrink-0 accent-[var(--canopy)]"
              checked={dualInvestorAck}
              onChange={(e) => setDualInvestorAck(e.target.checked)}
              required
            />
            <span>
              Ik bevestig dat deze betaling van{" "}
              <span className="font-medium">{usdAsEuroThenUsd(amountUsd ?? 0, fxRates)}</span>{" "}
              (boven $200) is goedgekeurd door{" "}
              <span className="font-medium">2 medeinvesteerders</span>.
            </span>
          </label>
        ) : null}

        <div className="space-y-2 rounded-xl border border-dashed border-[var(--canopy)]/35 bg-[var(--canopy)]/5 p-3">
          <Label htmlFor="receipt">Factuur / bon (verplicht)</Label>
          <Input
            id="receipt"
            name="receipt"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif"
            required
            className="h-auto min-h-11 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-[var(--canopy)] file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
            onChange={(e) => setReceiptName(e.target.files?.[0]?.name ?? "")}
          />
          <p className="text-xs text-muted-foreground">
            Op telefoon: kies foto of maak er één. Foto maximaal 25 MB, daarna
            verkleind. PDF maximaal 4 MB.
            {receiptName ? ` · gekozen: ${receiptName}` : ""}
          </p>
        </div>

        <div className="sticky bottom-[4.75rem] z-20 -mx-1 border-t border-border/60 bg-card/95 p-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <Button
            type="submit"
            disabled={loading}
            className="h-12 w-full text-base md:h-9 md:w-auto md:text-sm"
          >
            {loading ? "Bezig…" : "Boeking indienen"}
          </Button>
        </div>
      </form>

      <section className="rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-lg font-semibold">Kasboek</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Elke boeking staat eerst in euro, omgerekend met de huidige koers
              (€1 = $
              {fxRates.eurUsd.toLocaleString("nl-NL", {
                maximumFractionDigits: 4,
              })}
              {fxRates.source === "fallback" ? ", laatst opgeslagen" : ""}). Het
              dollarbedrag staat eronder ter referentie.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {(
              [
                ["all", "Alles"],
                ["pending", "Te keuren"],
                ["approved", "OK"],
                ["repay", "Nog terug te betalen"],
              ] as const
            ).map(([f, label]) => (
              <Button
                key={f}
                size="sm"
                className="h-10 sm:h-7"
                variant={filter === f ? "default" : "outline"}
                onClick={() => setFilter(f)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {/* Mobile cards */}
        <div className="mt-4 space-y-3 md:hidden">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Geen transacties in deze filter.</p>
          ) : (
            rows.map((t) => (
              <article key={t.id} className="rounded-xl border bg-background/70 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {t.direction === "in" ? "+" : "−"} {categoryLabel(t.category)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(t.transaction_date)}
                    </p>
                  </div>
                  <BookingAmount amountUsd={t.amount_usd} fxRates={fxRates} />
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t.description || "—"} · {t.funding} · {t.paid_by_name}
                  {t.currency !== "EUR" ? ` · bon ${money(t.amount, t.currency)}` : ""}
                  {t.claim_id
                    ? ` · community-gelden: ${openCommunityClaimById(t.claim_id)?.label ?? t.claim_id}`
                    : ""}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge t={t} />
                  {hasReceipt(t) ? (
                    <a
                      href={`/api/transactions/${t.id}/receipt`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
                    >
                      Bewijs openen
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">Geen bijlage</span>
                  )}
                </div>
                {canCorrect(user, t) ? (
                  <div className="mt-3">
                    <Button
                      className="h-11 w-full"
                      variant="outline"
                      onClick={() => setEditing(t)}
                    >
                      Aanpassen
                    </Button>
                  </div>
                ) : null}
                {user.role === "admin" && t.status === "pending" ? (
                  <div className="mt-3 flex gap-2">
                    {!needsOtherAdmin(user, t) ? (
                      <>
                        <Button
                          className="h-11 flex-1"
                          onClick={() => review(t.id, "approved")}
                        >
                          Goedkeuren
                        </Button>
                        <Button
                          className="h-11 flex-1"
                          variant="outline"
                          onClick={() => review(t.id, "rejected")}
                        >
                          Afwijzen
                        </Button>
                      </>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Wacht op andere admin
                      </p>
                    )}
                  </div>
                ) : null}
                {user.role === "admin" && isRepayableAdvance(t) ? (
                  <div className="mt-3">
                    {t.reimbursed_at ? (
                      <Button
                        className="h-11 w-full"
                        variant="outline"
                        onClick={() => markReimbursed(t.id, false)}
                      >
                        Terugzetten
                      </Button>
                    ) : (
                      <Button
                        className="h-11 w-full"
                        onClick={() => markReimbursed(t.id, true)}
                      >
                        Terugbetaald
                      </Button>
                    )}
                  </div>
                ) : null}
              </article>
            ))
          )}
        </div>

        {/* Desktop table */}
        <div className="mt-4 hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Bedrag</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground">
                    Geen transacties in deze filter.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell>{formatDate(t.transaction_date)}</TableCell>
                    <TableCell className="max-w-[28rem] whitespace-normal">
                      <p className="font-medium">
                        {t.direction === "in" ? "+" : "−"} {categoryLabel(t.category)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.description || "—"} · {t.funding} · {t.paid_by_name}
                        {t.currency !== "EUR"
                          ? ` · bon ${money(t.amount, t.currency)}`
                          : ""}
                        {t.claim_id
                          ? ` · community-gelden: ${openCommunityClaimById(t.claim_id)?.label ?? t.claim_id}`
                          : ""}
                      </p>
                      {hasReceipt(t) ? (
                        <a
                          href={`/api/transactions/${t.id}/receipt`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-xs font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
                        >
                          Bewijs: {t.receipt_name || "bijlage openen"}
                        </a>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">Geen bijlage</p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <StatusBadge t={t} />
                    </TableCell>
                    <TableCell className="text-right font-medium">
                      <BookingAmount amountUsd={t.amount_usd} fxRates={fxRates} />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-2">
                        {canCorrect(user, t) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditing(t)}
                          >
                            Aanpassen
                          </Button>
                        ) : null}
                        {user.role === "admin" &&
                        t.status === "pending" &&
                        !needsOtherAdmin(user, t) ? (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" onClick={() => review(t.id, "approved")}>
                              Goed
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => review(t.id, "rejected")}
                            >
                              Af
                            </Button>
                          </div>
                        ) : user.role === "admin" &&
                          t.status === "pending" &&
                          needsOtherAdmin(user, t) ? (
                          <p className="max-w-[9rem] whitespace-normal text-xs text-muted-foreground">
                            Wacht op andere admin
                          </p>
                        ) : user.role === "admin" && isRepayableAdvance(t) ? (
                          t.reimbursed_at ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markReimbursed(t.id, false)}
                            >
                              Terugzetten
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => markReimbursed(t.id, true)}
                            >
                              Terugbetaald
                            </Button>
                          )
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      <button
        type="button"
        onClick={scrollToForm}
        className="fixed bottom-[5.5rem] right-4 z-30 flex size-12 items-center justify-center rounded-full bg-[var(--canopy)] text-xl font-semibold text-white shadow-lg md:hidden"
        aria-label="Naar nieuwe boeking"
      >
        +
      </button>

      <CorrectionDialog
        booking={editing}
        fxRates={fxRates}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function CorrectionDialog({
  booking,
  fxRates,
  onClose,
  onSaved,
}: {
  booking: LedgerTransaction | null;
  fxRates: FxRates;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<AppCurrency>("USD");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [direction, setDirection] = useState<"in" | "uit">("uit");
  const [funding, setFunding] = useState<"kas" | "voorgeschoten">("kas");
  const [paidBy, setPaidBy] = useState("");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [ack, setAck] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setAmount(String(booking.amount));
    setCurrency(
      booking.currency === "EUR" || booking.currency === "NIO"
        ? booking.currency
        : "USD",
    );
    setCategory(booking.category);
    setDirection(booking.direction);
    setFunding(booking.funding);
    setPaidBy(booking.paid_by_name);
    setDate(String(booking.transaction_date).slice(0, 10));
    setDescription(booking.description);
    setAck(false);
  }, [booking]);

  const amountUsd = useMemo(() => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return null;
    const unchanged =
      booking &&
      Number(booking.amount) === value &&
      booking.currency === currency;
    if (unchanged) return Number(booking.amount_usd);
    return toUsd(value, currency, fxRates);
  }, [amount, currency, fxRates, booking]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    if (amountUsd != null && amountUsd > 200 && !ack) {
      toast.error(
        "Bevestig dat betalingen boven $200 door 2 medeinvesteerders zijn goedgekeurd.",
      );
      return;
    }
    setSaving(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/transactions/${booking.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          edit: {
            amount: Number(amount),
            currency,
            category,
            direction,
            funding,
            paid_by_name: paidBy,
            transaction_date: date,
            description,
            dual_investor_ack: ack,
          },
        }),
      },
    );
    setSaving(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Aanpassen mislukt");
      return;
    }
    toast.success(
      "Boeking aangepast. Een andere admin moet opnieuw goedkeuren.",
    );
    onSaved();
  }

  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Boeking aanpassen</DialogTitle>
          <DialogDescription>
            Corrigeer een fout, bijvoorbeeld Community-kas in plaats van
            Voorgeschoten (privé). Na opslaan moet een andere admin de boeking
            opnieuw goedkeuren. Tot die tijd telt een eerder goedgekeurde
            boeking niet mee in de kas.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={save}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Bedrag</Label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Valuta</Label>
              <Select
                value={currency}
                onValueChange={(v) => setCurrency(v as AppCurrency)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {APP_CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {currencyLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Datum</Label>
              <Input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Categorie</Label>
              <Select
                value={booking?.claim_id ? CLAIM_REPAYMENT_CATEGORY : category}
                onValueChange={setCategory}
                disabled={Boolean(booking?.claim_id)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(booking?.claim_id
                    ? [CLAIM_REPAYMENT_CATEGORY]
                    : CATEGORIES.filter((c) => c !== CLAIM_REPAYMENT_CATEGORY)
                  ).map((c) => (
                    <SelectItem key={c} value={c}>
                      {categoryLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Richting</Label>
              <Select
                value={direction}
                onValueChange={(v) => setDirection(v as "in" | "uit")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="uit">Uitgave</SelectItem>
                  <SelectItem value="in">Inkomen / storting in kas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Betaald uit</Label>
              <Select
                value={funding}
                onValueChange={(v) => setFunding(v as "kas" | "voorgeschoten")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="kas">Community-kas</SelectItem>
                  <SelectItem value="voorgeschoten">
                    Voorgeschoten (privé)
                  </SelectItem>
                </SelectContent>
              </Select>
              {funding === "voorgeschoten" ? (
                <p className="text-xs leading-relaxed text-[#6b1a12]">
                  Na goedkeuring kan een admin dit terugboeken naar de rekening
                  van degene die heeft voorgeschoten.
                </p>
              ) : null}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Betaald door</Label>
            <Input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Omschrijving</Label>
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {amountUsd != null && amountUsd > 200 ? (
            <label className="flex items-start gap-3 rounded-xl border border-[#c9844c]/45 bg-[#fff8f0] p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4"
                checked={ack}
                onChange={(e) => setAck(e.target.checked)}
              />
              <span>
                Ik bevestig dat deze betaling van {usdAsEuroThenUsd(amountUsd, fxRates)} is
                goedgekeurd door 2 medeinvesteerders.
              </span>
            </label>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Annuleren
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Bezig…" : "Correctie opslaan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
