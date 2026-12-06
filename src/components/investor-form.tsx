"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function InvestorForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    try {
      const res = await apiFetch("/api/investors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: form.get("display_name"),
          target_usd: Number(form.get("target_usd")),
          notes: form.get("notes"),
          contribution_amount: Number(form.get("contribution_amount") || 0),
          contribution_currency: "USD",
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success("Investeerder toegevoegd");
      formEl.reset();
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setLoading(false);
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3">
      <h2 className="font-heading text-lg font-semibold">Nieuwe investeerder</h2>
      <Hint>Gebruik voor een nieuwe unit. Optioneel meteen een eerste storting meenemen.</Hint>
      <div className="space-y-2">
        <Label htmlFor="display_name">Naam / unit</Label>
        <Input id="display_name" name="display_name" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="target_usd">Target (USD)</Label>
        <Input id="target_usd" name="target_usd" type="number" defaultValue={11000} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="contribution_amount">Eerste inleg (USD, optioneel)</Label>
        <Input id="contribution_amount" name="contribution_amount" type="number" step="0.01" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Notitie</Label>
        <Textarea id="notes" name="notes" rows={2} />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Toevoegen"}
      </Button>
    </form>
  );
}
