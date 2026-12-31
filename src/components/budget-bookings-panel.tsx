"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import type { BudgetBooking } from "@/lib/budget-pots";
import {
  CONTRIBUTION_MONTHS,
  MONTHLY_INVESTOR_EUR,
  contributionMonthLabel,
  groupBudgetBookings,
  splitAcrossPots,
} from "@/lib/budget-split";
import { euroThenUsd, formatDate, type FxRates } from "@/lib/format";

type PotOption = {
  id: string;
  label: string;
  monthly_eur: string;
  sort_order: number;
};
type InvestorOption = { id: string; display_name: string };

export function BudgetBookingsPanel({
  pots,
  investors,
  bookings,
  canBook,
  userId,
  defaultMonth,
  fxRates,
}: {
  pots: PotOption[];
  investors: InvestorOption[];
  bookings: BudgetBooking[];
  canBook: boolean;
  userId: string;
  defaultMonth: string;
  fxRates: FxRates;
}) {
  const router = useRouter();
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [mode, setMode] = useState<"bij" | "af">("bij");
  const [investorId, setInvestorId] = useState(investors[0]?.id ?? "");
  const [potId, setPotId] = useState(pots[0]?.id ?? "");
  const [amount, setAmount] = useState(String(MONTHLY_INVESTOR_EUR));
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [contributionMonth, setContributionMonth] = useState(defaultMonth);
  const [busy, setBusy] = useState(false);

  const amountNumber = Number(amount.replace(",", "."));
  const preview =
    mode === "bij" && Number.isFinite(amountNumber) && amountNumber > 0
      ? splitAcrossPots(amountNumber, pots)
      : [];
  const groups = useMemo(() => groupBudgetBookings(bookings), [bookings]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await apiRequest<{ error?: string }>("/api/budget-bookings", {
      method: "POST",
      body: JSON.stringify(
        mode === "bij"
          ? {
              kind: "investor",
              investor_id: investorId,
              amount_eur: amountNumber,
              description,
              booking_date: date,
              contribution_month: contributionMonth,
            }
          : {
              kind: "af",
              direction: "af",
              pot_id: potId,
              amount_eur: amountNumber,
              description,
              booking_date: date,
            },
      ),
    });
    setBusy(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt.");
      return;
    }
    toast.success(
      mode === "bij"
        ? "Maandbijdrage ingeboekt."
        : "Afboeking ingediend. De andere financiële admin moet die nog keuren.",
    );
    setDescription("");
    if (mode === "af") setAmount("");
    router.refresh();
  }

  async function review(id: string, status: "approved" | "rejected") {
    setBusy(true);
    const result = await apiRequest<{ error?: string }>(`/api/budget-bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Keuren mislukt.");
      return;
    }
    toast.success(status === "approved" ? "Budgetboeking goedgekeurd." : "Budgetboeking afgewezen.");
    router.refresh();
  }

  return (
    <section className="mb-8 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
      <h2 className="font-heading text-xl font-semibold">Budgetboekingen</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Inboeken gaat per investeerder. Kies de maand waarvoor de bijdrage is; die maand staat daarna
        in het betalingsoverzicht. Het bedrag, standaard {euroThenUsd(MONTHLY_INVESTOR_EUR, fxRates)}, wordt
        vanzelf over de potjes verdeeld en telt meteen mee. Afboeken gaat per potje en telt pas mee
        na goedkeuring door de andere financiële admin. Beide tellen mee in de kasstand op de homepage.
      </p>

      {canBook ? (
        <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="grid gap-1.5 md:col-span-2">
            <Label htmlFor="budget-mode">Soort boeking</Label>
            <Select
              value={mode}
              onValueChange={(value) => {
                const next = value === "af" ? "af" : "bij";
                setMode(next);
                setAmount(next === "bij" ? String(MONTHLY_INVESTOR_EUR) : "");
              }}
            >
              <SelectTrigger id="budget-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bij">Inboeken — bijdrage van een investeerder</SelectItem>
                <SelectItem value="af">Afboeken — uitgave uit een potje</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {mode === "bij" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="budget-investor">Investeerder</Label>
              <Select value={investorId} onValueChange={setInvestorId}>
                <SelectTrigger id="budget-investor" className="w-full">
                  <SelectValue placeholder="Kies een investeerder" />
                </SelectTrigger>
                <SelectContent>
                  {investors.map((investor) => (
                    <SelectItem key={investor.id} value={investor.id}>
                      {investor.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor="budget-pot">Potje</Label>
              <Select value={potId} onValueChange={setPotId}>
                <SelectTrigger id="budget-pot" className="w-full">
                  <SelectValue placeholder="Kies een potje" />
                </SelectTrigger>
                <SelectContent>
                  {pots.map((pot) => (
                    <SelectItem key={pot.id} value={pot.id}>
                      {pot.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid gap-1.5">
            <Label htmlFor="budget-amount">Bedrag in euro</Label>
            <Input
              id="budget-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder={mode === "bij" ? "200,00" : "83,00"}
              required
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="budget-date">Datum</Label>
            <Input
              id="budget-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </div>
          {mode === "bij" ? (
            <div className="grid gap-1.5">
              <Label htmlFor="budget-month">Voor welke maand</Label>
              <Select value={contributionMonth} onValueChange={setContributionMonth}>
                <SelectTrigger id="budget-month" className="w-full">
                  <SelectValue placeholder="Kies een maand" />
                </SelectTrigger>
                <SelectContent>
                  {CONTRIBUTION_MONTHS.map((month) => (
                    <SelectItem key={month.key} value={month.key}>
                      {month.key === "2026-12"
                        ? "December 2026"
                        : month.key === "2027-12"
                          ? "December 2027"
                          : `${month.label} 2027`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="grid gap-1.5 md:col-span-2">
            <Label htmlFor="budget-note">Toelichting</Label>
            <Textarea
              id="budget-note"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={
                mode === "bij"
                  ? "Bijvoorbeeld: maandbijdrage december 2026"
                  : "Bijvoorbeeld: watertank"
              }
              rows={2}
            />
          </div>

          {mode === "bij" && preview.length > 0 ? (
            <div className="rounded-xl border bg-background/70 p-3 text-sm md:col-span-2">
              <p className="font-medium">Verdeling over de potjes</p>
              <ul className="mt-2 space-y-1">
                {preview.map((line) => {
                  const pot = pots.find((item) => item.id === line.pot_id);
                  return (
                    <li key={line.pot_id} className="flex items-baseline justify-between gap-4">
                      <span>{pot?.label ?? line.pot_id}</span>
                      <span className="tabular-nums">{euroThenUsd(line.amount_eur, fxRates)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div>
            <Button
              type="submit"
              disabled={busy || (mode === "bij" ? !investorId : !potId)}
            >
              Boeking indienen
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Alleen de financiële admin, Johannes en Ferry, kan inboeken of een potje afboeken.
        </p>
      )}

      <div className="mt-5 space-y-2">
        {groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen budgetboekingen. Alle potjes staan op € 0.</p>
        ) : (
          groups.map((group) => {
            const own = group.created_by === userId;
            return (
              <article
                key={group.id}
                className="flex flex-col gap-2 rounded-xl border bg-background/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {group.direction === "bij" ? "In" : "Af"} {euroThenUsd(group.amount_eur, fxRates)}
                    {group.investor_name ? ` · ${group.investor_name}` : ""}
                    {group.direction === "bij" && group.contribution_month
                      ? ` · ${contributionMonthLabel(group.contribution_month.slice(0, 7))}`
                      : ""}
                    {group.direction === "af" ? ` · ${group.lines[0]?.pot_label ?? ""}` : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(group.booking_date)}
                    {group.description ? ` · ${group.description}` : ""}
                    {group.created_by_name ? ` · ${group.created_by_name}` : ""}
                  </p>
                  {group.direction === "bij" ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {group.lines
                        .map((line) => `${line.pot_label} ${euroThenUsd(line.amount_eur, fxRates)}`)
                        .join(" · ")}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={group.status === "approved" ? "default" : "outline"}>
                    {group.status === "pending"
                      ? "Te keuren"
                      : group.status === "approved"
                        ? group.direction === "bij"
                          ? "Ingeboekt"
                          : "Goedgekeurd"
                        : "Afgewezen"}
                  </Badge>
                  {canBook && group.status === "pending" && !own ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => review(group.id, "approved")}
                      >
                        Goedkeuren
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => review(group.id, "rejected")}
                      >
                        Afwijzen
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
