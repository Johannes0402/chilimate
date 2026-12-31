"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function BudgetForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    const result = await apiRequest<{ error?: string }>("/api/budget", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        year: Number(form.get("year")),
        label: form.get("label"),
        planned_eur: Number(form.get("planned_eur")),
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
    toast.success("Begrotingspost toegevoegd");
    formEl.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3 max-w-lg">
      <h2 className="font-heading text-lg font-semibold">Post toevoegen</h2>
      <Hint>Voor 2025 en 2026. De begroting 2027 staat vast volgens het overzicht hierboven.</Hint>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="year">Jaar</Label>
          <Input id="year" name="year" type="number" defaultValue={2026} required className="h-11 text-base md:h-8 md:text-sm" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="planned_eur">Gepland (EUR)</Label>
          <Input id="planned_eur" name="planned_eur" type="number" step="0.01" required className="h-11 text-base md:h-8 md:text-sm" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="label">Label</Label>
        <Input id="label" name="label" required className="h-11 text-base md:h-8 md:text-sm" />
      </div>
      <Button type="submit" className="h-12 w-full text-base md:h-9 md:w-auto md:text-sm" disabled={loading}>
        {loading ? "Bezig…" : "Toevoegen"}
      </Button>
    </form>
  );
}
