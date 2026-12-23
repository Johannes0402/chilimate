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
  ProposalMeetingAdminResponse,
  ProposalMeetingResponse,
  ProposalMeetingSlot,
} from "@/lib/types";

export function ProposalMeetingPanel({
  proposalId,
  slots,
  responses,
  adminResponses,
  mySlotIds,
  myNoneAvailable,
  canAnswer,
  answerAsAdmin,
  canSchedule,
  adminAnswered,
  answeredCount,
  unitCount,
  neededCount,
}: {
  proposalId: string;
  slots: ProposalMeetingSlot[];
  responses: ProposalMeetingResponse[];
  adminResponses: ProposalMeetingAdminResponse[];
  mySlotIds: string[];
  myNoneAvailable: boolean;
  canAnswer: boolean;
  answerAsAdmin: boolean;
  canSchedule: boolean;
  adminAnswered: boolean;
  answeredCount: number;
  unitCount: number;
  neededCount: number;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(mySlotIds);
  const [none, setNone] = useState(myNoneAvailable);
  const [callMode, setCallMode] = useState<"portal" | "external">("portal");
  const [externalUrl, setExternalUrl] = useState("");
  const [confirmed, setConfirmed] = useState(false);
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
  const enoughResponses = answeredCount >= neededCount;
  const canLock = canSchedule && adminAnswered && enoughResponses && best > 0;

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
    if (!confirmed) {
      toast.error("Vink aan dat je de beschikbaarheid bevestigt en de datum vastzet.");
      return;
    }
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
        confirmed: true,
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
        data jullie kunnen. Een admin geeft ook de eigen voorkeur door. De datum
        gaat pas vast als minstens {neededCount} van {unitCount} units hebben
        gereageerd, en de admin dat met het vinkje bevestigt. Het gesprek open
        je standaard vanuit het portaal. Een admin kan ook een andere link
        gebruiken.
      </p>

      {canAnswer ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void saveAvailability();
          }}
        >
          <p className="text-sm font-medium">
            {answerAsAdmin
              ? "Jouw beschikbaarheid als admin"
              : "Beschikbaarheid van jullie unit"}
          </p>
          {answerAsAdmin ? (
            <p className="text-sm text-muted-foreground">
              Deze voorkeur telt niet als extra unitstem. Sla hem op voordat je
              een datum vastzet.
            </p>
          ) : null}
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
            {canLock && (counts.get(slot.id) ?? 0) === best ? (
              <Button
                type="button"
                className="mt-2"
                disabled={busy || !confirmed}
                onClick={() => void schedule(slot.id)}
              >
                Deze datum vastzetten en opnieuw laten stemmen
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {canSchedule ? (
        <div className="mt-4 space-y-3 rounded-xl border bg-background/70 p-3">
          <p className="text-sm font-medium">Datum vastzetten</p>
          <p className="text-sm text-muted-foreground">
            {answeredCount === 1
              ? "1 unit heeft gereageerd."
              : `${answeredCount} units hebben gereageerd.`}{" "}
            Vastzetten kan vanaf {neededCount} van {unitCount} units. Een
            reactie telt mee, ook als geen van de 3 data lukt. De voorkeur van
            een admin zonder unit telt niet als extra unitstem.
          </p>
          {!adminAnswered ? (
            <p className="text-sm">
              Sla eerst je eigen beschikbaarheid op. Daarna kun je de datum
              bevestigen.
            </p>
          ) : null}
          {adminAnswered && !enoughResponses ? (
            <p className="text-sm">
              Er zijn nog niet genoeg reacties om een datum vast te zetten.
            </p>
          ) : null}
          {adminAnswered && enoughResponses && best <= 0 ? (
            <p className="text-sm">
              Nog geen unit kan op een van deze data. Een datum vastzetten kan
              pas als minstens één unit een datum heeft aangevinkt.
            </p>
          ) : null}
          {canLock ? (
            <>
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
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 size-4 accent-[var(--canopy)]"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                <span>
                  Ik bevestig de beschikbaarheid en zet de gekozen datum vast
                </span>
              </label>
            </>
          ) : null}
        </div>
      ) : null}

      {responses.length > 0 || adminResponses.length > 0 ? (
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
          {adminResponses.map((response) => (
            <li key={response.user_id}>
              Voorkeur van admin {response.admin_name || "admin"}:{" "}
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
