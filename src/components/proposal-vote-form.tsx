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
    value: "nee",
    label: "Nee / tegen",
    help: "Een tegenvoorstel is verplicht. Dit veld is niet om de Nee te onderbouwen.",
  },
  {
    value: "groepsoverleg",
    label: "Groepsoverleg benodigd via Portal Call",
    help: "Dit is geen Ja en geen Nee. De stemming pauzeert tot er een datum voor de Portal Call is gekozen.",
  },
];

export function ProposalVoteForm({
  proposalId,
  initialChoice,
  initialCounter,
  initialComment,
  unitName,
  meetingAlreadyOpen = false,
  previewOnly = false,
}: {
  proposalId: string;
  initialChoice?: ProposalVoteChoice | null;
  initialCounter?: string;
  initialComment?: string;
  unitName?: string;
  meetingAlreadyOpen?: boolean;
  previewOnly?: boolean;
}) {
  const router = useRouter();
  const selectable =
    initialChoice === "ok" || initialChoice === "nee" || initialChoice === "groepsoverleg"
      ? initialChoice
      : "";
  const [choice, setChoice] = useState<ProposalVoteChoice | "">(selectable);
  const [slots, setSlots] = useState(["", "", ""]);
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
    if (choice === "groepsoverleg" && !meetingAlreadyOpen && slots.some((slot) => !slot)) {
      toast.error("Vul 3 data met tijd in voor de Portal Call.");
      return;
    }
    const form = new FormData(e.currentTarget);
    const counter = String(form.get("counter_proposal") ?? "").trim();
    if (choice === "nee" && !counter) {
      toast.error(
        "Bij Nee is een tegenvoorstel verplicht. Beschrijf wat jullie in plaats daarvan voorstellen, niet waarom jullie tegen zijn.",
      );
      return;
    }
    setLoading(true);
    const result = await apiRequest<{
      error?: string;
      choice?: string;
      email?: { sent?: number; error?: string };
    }>(
      `/api/proposals/${proposalId}/vote`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          choice,
          counter_proposal: form.get("counter_proposal"),
          comment: form.get("comment"),
          slots: choice === "groepsoverleg" && !meetingAlreadyOpen ? slots : undefined,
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
      choice === "groepsoverleg"
        ? result.data.email?.error
          ? "Groepsoverleg aangevraagd. De mail aan de leden is niet verstuurd."
          : "Groepsoverleg aangevraagd. De leden krijgen een mail om hun beschikbaarheid door te geven."
        : initialChoice
          ? "Stem bijgewerkt"
          : "Stem opgeslagen — bedankt",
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
          een extra opmerking toevoegen zonder de stem te wijzigen. Bij Ok mag
          je optioneel een opmerking meegeven. Bij Nee is een tegenvoorstel
          verplicht. Dat veld is niet bedoeld om de Nee te onderbouwen, maar om
          te zeggen wat jullie in plaats daarvan voorstellen. Groepsoverleg is
          geen Ja en geen Nee.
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

      {choice === "ok" ? (
        <div className="space-y-2">
          <Label htmlFor="comment">Opmerking (optioneel)</Label>
          <Textarea
            id="comment"
            name="comment"
            rows={3}
            defaultValue={initialComment ?? ""}
            placeholder="Akkoord, maar ik heb nog een vraag of kanttekening…"
          />
        </div>
      ) : null}

      {choice === "nee" ? (
        <div className="space-y-2">
          <Label htmlFor="counter_proposal">Tegenvoorstel (verplicht)</Label>
          <p className="text-sm text-muted-foreground">
            Schrijf wat jullie unit in plaats van dit voorstel wil. Een Nee
            zonder tegenvoorstel kan niet worden ingediend. Dit veld is geen
            ruimte om de Nee te onderbouwen.
          </p>
          <Textarea
            id="counter_proposal"
            name="counter_proposal"
            rows={4}
            aria-required={!previewOnly}
            defaultValue={initialCounter ?? ""}
            placeholder="Wat stellen jullie in plaats van dit voorstel voor?"
          />
        </div>
      ) : null}

      {choice === "groepsoverleg" && !meetingAlreadyOpen ? (
        <div className="space-y-3 rounded-xl border bg-background/70 p-3">
          <p className="text-sm font-medium">3 momenten voor de Portal Call (Amsterdamse tijd)</p>
          <p className="text-xs text-muted-foreground">
            De andere investeerders geven daarna aan op welke van deze data zij
            kunnen. Kies 3 verschillende momenten die nog moeten komen.
          </p>
          {slots.map((slot, index) => (
            <div key={index} className="space-y-1">
              <Label htmlFor={`slot-${index}`}>Datum en tijd {index + 1}</Label>
              <Input
                id={`slot-${index}`}
                type="datetime-local"
                required={!previewOnly}
                value={slot}
                onChange={(event) =>
                  setSlots((current) =>
                    current.map((value, slotIndex) =>
                      slotIndex === index ? event.target.value : value,
                    ),
                  )
                }
              />
            </div>
          ))}
        </div>
      ) : null}

      {choice === "groepsoverleg" && meetingAlreadyOpen ? (
        <p className="text-sm text-muted-foreground">
          Er staan al 3 momenten voor de Portal Call klaar. Jullie unit sluit aan bij die
          planning.
        </p>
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
