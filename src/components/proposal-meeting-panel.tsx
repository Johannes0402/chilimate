"use client";

import { apiRequest } from "@/lib/api-fetch";
import { formatAmsterdamDateTime } from "@/lib/format";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  ProposalMeetingResponse,
  ProposalMeetingSlot,
} from "@/lib/types";

export function ProposalMeetingPanel({
  proposalId,
  slots,
  responses,
  mySlotIds,
  myNoneAvailable,
  canAnswer,
  canSchedule,
}: {
  proposalId: string;
  slots: ProposalMeetingSlot[];
  responses: ProposalMeetingResponse[];
  mySlotIds: string[];
  myNoneAvailable: boolean;
  canAnswer: boolean;
  canSchedule: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(mySlotIds);
  const [none, setNone] = useState(myNoneAvailable);
  const [callMode, setCallMode] = useState<"portal" | "external">("portal");
  const [externalUrl, setExternalUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const map = new Map(slots.map((slot) => [slot.id, 0]));
    for (const response of responses) {
      if (response.none_available) continue;
      for (const slotId of response.slot_ids) {
        map.set(slotId, (map.get(slotId) ?? 0) + 1);
      }
    }
    return map;
  }, [responses, slots]);
  const best = Math.max(0, ...counts.values());

  async function saveAvailability() {
    setBusy(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposalId}/meeting/availability`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slot_ids: none ? [] : selected,
          none_available: none,
        }),
      },
    );
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt");
      return;
    }
    toast.success("Beschikbaarheid opgeslagen");
    router.refresh();
  }

  async function schedule(slotId: string) {
    if (callMode === "external" && !externalUrl.trim()) {
      toast.error("Vul de link in voor het gesprek buiten het portaal.");
      return;
    }
    setBusy(true);
    const result = await apiRequest<{
      error?: string;
      email?: { sent?: number; configured?: boolean; error?: string };
    }>(`/api/proposals/${proposalId}/meeting/schedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slot_id: slotId,
        call_mode: callMode,
        external_url: callMode === "external" ? externalUrl.trim() : undefined,
      }),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Datum vastzetten mislukt");
      return;
    }
    if (result.data.email?.configured === false) {
      toast.success("Datum vastgezet. De mail kon niet worden verstuurd.");
    } else {
      toast.success("Datum vastgezet. Investeerders krijgen een mail met de inloglink.");
    }
    router.refresh();
  }

  return (
    <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-xl font-semibold">
        Groepsoverleg benodigd via Portal Call
      </h2>
      <p className="mt-2 text-sm leading-relaxed">
        De Ja/Nee-stemming is gepauzeerd. Geef per unit aan op welke van deze 3
        data jullie kunnen. Daarna zet een admin één datum vast. Het gesprek
        open je standaard vanuit het portaal. Een admin kan ook een andere link
        gebruiken.
      </p>
      {canSchedule ? (
        <div className="mt-4 space-y-3 rounded-xl border bg-background/70 p-3">
          <p className="text-sm font-medium">Gesprek bij het vastzetten</p>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="call-mode"
              className="mt-1 size-4 accent-[var(--canopy)]"
              checked={callMode === "portal"}
              onChange={() => setCallMode("portal")}
            />
            <span>Gesprek via het portaal, tabblad Online overleg</span>
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="call-mode"
              className="mt-1 size-4 accent-[var(--canopy)]"
              checked={callMode === "external"}
              onChange={() => setCallMode("external")}
            />
            <span>Afwijken: andere link, bijvoorbeeld Brave Talk</span>
          </label>
          {callMode === "external" ? (
            <div className="space-y-1">
              <Label htmlFor="external-url">https-link van het gesprek</Label>
              <Input
                id="external-url"
                type="url"
                value={externalUrl}
                onChange={(event) => setExternalUrl(event.target.value)}
                placeholder="https://"
              />
            </div>
          ) : null}
        </div>
      ) : null}
      <ul className="mt-4 space-y-2">
        {slots.map((slot) => (
          <li key={slot.id} className="rounded-xl border px-3 py-3 text-sm">
            <p className="font-medium">
              {formatAmsterdamDateTime(slot.starts_at)} (Amsterdamse tijd)
            </p>
            <p className="mt-1 text-muted-foreground">
              {(counts.get(slot.id) ?? 0) === 1
                ? "1 unit kan"
                : `${counts.get(slot.id) ?? 0} units kunnen`}
            </p>
            {canSchedule && (counts.get(slot.id) ?? 0) === best ? (
              <Button
                type="button"
                className="mt-2"
                disabled={busy}
                onClick={() => void schedule(slot.id)}
              >
                Deze datum vastzetten en opnieuw laten stemmen
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {canAnswer ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void saveAvailability();
          }}
        >
          <p className="text-sm font-medium">Beschikbaarheid van jullie unit</p>
          {slots.map((slot) => (
            <label key={slot.id} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1 size-4 accent-[var(--canopy)]"
                checked={!none && selected.includes(slot.id)}
                onChange={(event) => {
                  setNone(false);
                  setSelected((current) =>
                    event.target.checked
                      ? [...current, slot.id]
                      : current.filter((id) => id !== slot.id),
                  );
                }}
              />
              <span>{formatAmsterdamDateTime(slot.starts_at)} (Amsterdamse tijd)</span>
            </label>
          ))}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-[var(--canopy)]"
              checked={none}
              onChange={(event) => {
                setNone(event.target.checked);
                if (event.target.checked) setSelected([]);
              }}
            />
            <span>Geen van deze 3 data lukt</span>
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Bezig…" : "Beschikbaarheid opslaan"}
          </Button>
        </form>
      ) : null}

      {responses.length > 0 ? (
        <ul className="mt-4 space-y-1 text-sm text-muted-foreground">
          {responses.map((response) => (
            <li key={response.investor_id}>
              {response.investor_name || "Unit"}:{" "}
              {response.none_available
                ? "geen van de 3 data"
                : response.slot_ids.length === 1
                  ? "1 datum"
                  : `${response.slot_ids.length} data`}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Nog geen unit heeft beschikbaarheid doorgegeven.
        </p>
      )}
    </section>
  );
}
