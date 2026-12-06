"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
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
    try {
      const res = await apiFetch("/api/budget", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(form.get("year")),
          label: form.get("label"),
          planned_usd: Number(form.get("planned_usd")),
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success("Begrotingspost toegevoegd");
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
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3 max-w-lg">
      <h2 className="font-heading text-lg font-semibold">Post toevoegen</h2>
      <Hint>Bijv. “Zonnepanelen” voor 2026.</Hint>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="year">Jaar</Label>
          <Input id="year" name="year" type="number" defaultValue={2026} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="planned_usd">Gepland USD</Label>
          <Input id="planned_usd" name="planned_usd" type="number" step="0.01" required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="label">Label</Label>
        <Input id="label" name="label" required />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Toevoegen"}
      </Button>
    </form>
  );
}
