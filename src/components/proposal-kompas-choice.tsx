"use client";

import { apiRequest } from "@/lib/api-fetch";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Proposal } from "@/lib/types";

export function ProposalKompasChoice({ proposal }: { proposal: Proposal }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"record" | "skip" | null>(null);
  const bodyTooLong = proposal.body.trim().length > 8_000;

  async function submit(action: "record" | "skip", form?: HTMLFormElement) {
    setBusy(action);
    const data = form ? new FormData(form) : null;
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposal.id}/kompas`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          title: data?.get("title"),
          body: data?.get("body"),
        }),
      },
    );
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt");
      return;
    }
    toast.success(
      action === "record"
        ? "Afspraak vastgelegd in het Kompas"
        : "Niet vastgelegd in het Kompas",
    );
    setOpen(false);
    router.refresh();
  }

  if (proposal.kompas_choice === "recorded") {
    return (
      <section className="mt-6 rounded-2xl border border-[var(--canopy)]/25 bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Kompas</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Deze afspraak is vastgelegd in het Kompas.
        </p>
        <Button asChild variant="outline" className="mt-3">
          <Link href="/kompas">Open Kompas</Link>
        </Button>
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-2xl border border-[var(--canopy)]/25 bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-xl font-semibold">Kompas</h2>
      <Hint>
        Niet elke aangenomen afspraak hoeft in het Kompas. Kies zelf of deze
        beslissing daar ook wordt vastgelegd.
      </Hint>
      {proposal.kompas_choice === "skipped" ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Je hebt gekozen om dit niet in het Kompas vast te leggen. Je kunt dat
          later alsnog doen.
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={() => setOpen((value) => !value)}>
          {open ? "Sluit formulier" : "Vastleggen in Kompas"}
        </Button>
        {proposal.kompas_choice !== "skipped" ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy !== null}
            onClick={() => submit("skip")}
          >
            {busy === "skip" ? "Bezig…" : "Niet vastleggen"}
          </Button>
        ) : null}
      </div>

      {open ? (
        <form
          className="mt-4 space-y-3 rounded-xl border bg-background/70 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit("record", event.currentTarget);
          }}
        >
          <p className="text-sm text-muted-foreground">
            Pas titel en tekst aan als het Kompas een kortere afspraak nodig
            heeft. Het voorstel zelf blijft ongewijzigd.
          </p>
          {bodyTooLong ? (
            <p className="text-sm text-amber-800 dark:text-amber-200">
              De voorsteltekst is langer dan het Kompas toelaat. Kort de tekst
              hieronder in tot maximaal 8000 tekens.
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="kompas_title">Titel</Label>
            <Input
              id="kompas_title"
              name="title"
              required
              maxLength={200}
              defaultValue={proposal.title}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="kompas_body">Tekst</Label>
            <Textarea
              id="kompas_body"
              name="body"
              rows={6}
              required
              maxLength={8_000}
              defaultValue={proposal.body.slice(0, 8_000)}
            />
          </div>
          <Button type="submit" disabled={busy !== null}>
            {busy === "record" ? "Bezig…" : "Opslaan in Kompas"}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
