"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ProposalVoteChoice } from "@/lib/types";

const CHOICES: Array<{
  value: ProposalVoteChoice;
  label: string;
  help: string;
}> = [
  {
    value: "ok",
    label: "Ok / akkoord",
    help: "Je steunt dit voorstel. Optioneel kun je een opmerking meegeven.",
  },
  {
    value: "geen_mening",
    label: "Geen mening (telt als akkoord)",
    help: "Dit telt als steun. Optioneel kun je een opmerking meegeven.",
  },
  {
    value: "nee",
    label: "Nee / tegen",
    help: "Vereist een tegenvoorstel.",
  },
];

export function ProposalVoteForm({
  proposalId,
  initialChoice,
  initialCounter,
  initialComment,
  unitName,
  previewOnly = false,
}: {
  proposalId: string;
  initialChoice?: ProposalVoteChoice | null;
  initialCounter?: string;
  initialComment?: string;
  unitName?: string;
  /** Admin/builder view without stemrecht — full UI, submit blocked. */
  previewOnly?: boolean;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<ProposalVoteChoice | "">(
    initialChoice ?? "",
  );
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (previewOnly) {
      toast.message("Geen stemrecht — dit is alleen een voorvertoning.");
      return;
    }
    if (!choice) {
      toast.error("Kies een stemoptie");
      return;
    }
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const result = await apiRequest<{ error?: string; choice?: string }>(
      `/api/proposals/${proposalId}/vote`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          choice,
          counter_proposal: form.get("counter_proposal"),
          comment: form.get("comment"),
        }),
      },
    );
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Stemmen mislukt");
      return;
    }

    toast.success(
      initialChoice ? "Stem bijgewerkt" : "Stem opgeslagen — bedankt",
    );
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {previewOnly ? (
        <p className="rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Voorvertoning (admin): je hebt geen stemrecht. Je mag het biljet
          doorklikken om te zien hoe het werkt; indienen is uitgeschakeld.
        </p>
      ) : (
        <Hint>
          {unitName
            ? `Dit is de stem van unit “${unitName}”. Partners in dezelfde unit delen één stem.`
            : "Stemmen gaat per investeerder-unit, niet per login."}{" "}
          Wie als unit niet stemt vóór de deadline, telt stilzwijgend als
          akkoord. Tot de deadline mag iemand uit de unit de unitstem nog
          bijwerken. Als de unit al heeft gestemd, kan een ander unitlid nog
          een extra opmerking toevoegen zonder de stem te wijzigen. Bij Ok
          en bij Geen mening mag je optioneel een opmerking of vraag
          toevoegen. Geen mening telt als akkoord.
        </Hint>
      )}
      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">
          {previewOnly ? "Stembiljet (voorbeeld)" : "Stem van jullie unit"}
        </legend>
        {CHOICES.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 transition hover:border-[var(--canopy)]/40"
          >
            <input
              type="radio"
              name="choice"
              value={option.value}
              checked={choice === option.value}
              onChange={() => setChoice(option.value)}
              className="mt-1 size-4 accent-[var(--canopy)]"
            />
            <span>
              <span className="block font-medium">{option.label}</span>
              <span className="text-sm text-muted-foreground">
                {option.help}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {choice === "ok" || choice === "geen_mening" ? (
        <div className="space-y-2">
          <Label htmlFor="comment">Opmerking (optioneel)</Label>
          <Textarea
            id="comment"
            name="comment"
            rows={3}
            defaultValue={initialComment ?? ""}
            placeholder={
              choice === "geen_mening"
                ? "Geen mening, maar ik heb nog een vraag of kanttekening…"
                : "Akkoord, maar ik heb nog een vraag of kanttekening…"
            }
          />
          <p className="text-xs text-muted-foreground">
            {choice === "geen_mening"
              ? "Geen mening telt als akkoord. Een opmerking verandert die telling niet."
              : "Handig als je instemt, maar nog vragen of opmerkingen hebt. Telt niet als tegenstem."}
          </p>
        </div>
      ) : null}

      {choice === "nee" ? (
        <div className="space-y-2">
          <Label htmlFor="counter_proposal">Tegenvoorstel</Label>
          <Textarea
            id="counter_proposal"
            name="counter_proposal"
            rows={4}
            required={!previewOnly}
            defaultValue={initialCounter ?? ""}
            placeholder="Wat stel je in plaats hiervan voor?"
          />
        </div>
      ) : null}

      <Button type="submit" disabled={previewOnly || loading || !choice}>
        {previewOnly
          ? "Geen stemrecht"
          : loading
            ? "Bezig…"
            : initialChoice
              ? "Stem bijwerken"
              : "Stem indienen"}
      </Button>
    </form>
  );
}
