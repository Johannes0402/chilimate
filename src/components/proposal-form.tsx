"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ProposalForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const acknowledge = form.get("acknowledge_silent") === "on";

    const result = await apiRequest<{
      error?: string;
      id?: string;
      email?: {
        configured?: boolean;
        attempted?: number;
        sent?: number;
        failed?: number;
        error?: string;
      };
    }>("/api/proposals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.get("title"),
        body: form.get("body"),
        category: form.get("category"),
        voting_days: Number(form.get("voting_days")),
        acknowledge_silent: acknowledge,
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

    const mail = result.data.email;
    if (!mail?.configured) {
      toast.success("Voorstel geplaatst (e-mail niet geconfigureerd)");
    } else if ((mail.failed ?? 0) > 0) {
      toast.warning(
        `Voorstel geplaatst — e-mail ${mail.sent ?? 0}/${mail.attempted ?? 0} verstuurd`,
      );
    } else if ((mail.sent ?? 0) > 0) {
      toast.success(`Voorstel geplaatst en gemaild aan ${mail.sent} leden`);
    } else {
      toast.success(
        mail.error || "Voorstel geplaatst (geen actieve ontvangers)",
      );
    }

    if (result.data.id) router.push(`/voorstellen/${result.data.id}`);
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3"
    >
      <h2 className="font-heading text-lg font-semibold">Nieuw voorstel</h2>
      <Hint>
        Alle actieve leden krijgen een e-mail met alleen de titel en een link.
        Stemmen: één stem per investeerder-unit (koppels zoals Ferry/Yashodra
        tellen als één). Units die niet stemmen, tellen stilzwijgend als
        akkoord.
      </Hint>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="title">Titel</Label>
          <Input id="title" name="title" required maxLength={200} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Soort</Label>
          <select
            id="category"
            name="category"
            required
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            defaultValue="verbetering"
          >
            <option value="verbetering">Verbetering</option>
            <option value="investering">Investering</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Beschrijving</Label>
        <Textarea
          id="body"
          name="body"
          rows={7}
          required
          placeholder="Wat stel je voor, waarom, en wat is het gevolg als we akkoord gaan?"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="voting_days">Stemtermijn (dagen)</Label>
        <Input
          id="voting_days"
          name="voting_days"
          type="number"
          min={3}
          max={30}
          defaultValue={14}
          required
        />
        <p className="text-xs text-muted-foreground">
          Minimaal 3, maximaal 30 dagen. De termijn eindigt in Amsterdamse
          tijd. Halverwege krijgen niet-stemmers een herinnering.
        </p>
      </div>
      <label className="flex items-start gap-2 text-sm leading-relaxed">
        <input
          type="checkbox"
          name="acknowledge_silent"
          className="mt-1 size-4 accent-[var(--canopy)]"
          required
        />
        <span>
          Ik begrijp: één stem per investeerder-unit, en units die niet stemmen
          tellen stilzwijgend als <strong>akkoord</strong>.
        </span>
      </label>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Voorstel indienen"}
      </Button>
    </form>
  );
}
