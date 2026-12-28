"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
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
import { APP_CURRENCIES, currencyLabel, type AppCurrency } from "@/lib/format";

export function ContributionForm({
  investors,
}: {
  investors: Array<{ id: string; display_name: string }>;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [investorId, setInvestorId] = useState(investors[0]?.id ?? "");
  const [currency, setCurrency] = useState<AppCurrency>("EUR");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    const result = await apiRequest<{ error?: string }>("/api/contributions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        investor_id: investorId,
        amount: Number(form.get("amount")),
        currency,
        contributed_on: form.get("contributed_on"),
        note: form.get("note"),
      }),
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
    toast.success("Inleg geboekt");
    formEl.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3">
      <h2 className="font-heading text-lg font-semibold">Inleg boeken</h2>
      <Hint>Kapitaalinleg in euro (land/bouw), niet de jaarlijkse community-bijdrage. Een ander valutabedrag wordt bij het tonen naar euro omgerekend.</Hint>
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
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="amount">Bedrag</Label>
          <Input id="amount" name="amount" type="number" inputMode="decimal" step="0.01" required className="h-11 text-base md:h-8 md:text-sm" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="currency">Valuta</Label>
          <Select
            value={currency}
            onValueChange={(v) => setCurrency(v as AppCurrency)}
          >
            <SelectTrigger id="currency" className="h-11 md:h-8">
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
      </div>
      <div className="space-y-2">
        <Label htmlFor="contributed_on">Datum</Label>
        <Input
          id="contributed_on"
          name="contributed_on"
          type="date"
          className="h-11 text-base md:h-8 md:text-sm"
          defaultValue={new Date().toISOString().slice(0, 10)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="note">Notitie</Label>
        <Input id="note" name="note" placeholder="Extra inleg / 1e storting" className="h-11 text-base md:h-8 md:text-sm" />
      </div>
      <Button type="submit" className="h-12 w-full text-base md:h-9 md:w-auto md:text-sm" disabled={loading || !investorId}>
        {loading ? "Bezig…" : "Boeken"}
      </Button>
    </form>
  );
}
