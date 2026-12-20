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
import type { Proposal, ProposalVote } from "@/lib/types";

export function ProposalAdminActions({
  proposal,
  neeVotes,
  allVotesIn = false,
  missingVotes = 0,
}: {
  proposal: Proposal;
  neeVotes: ProposalVote[];
  allVotesIn?: boolean;
  missingVotes?: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<"aangenomen" | "afgewezen" | "close" | null>(
    null,
  );
  const [spawnVoteId, setSpawnVoteId] = useState<string | null>(null);
  const [spawnLoading, setSpawnLoading] = useState(false);

  async function closeNow() {
    setBusy("close");
    const result = await apiRequest<{ error?: string; outcome?: string }>(
      `/api/proposals/${proposal.id}/close`,
      { method: "POST" },
    );
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Afronden mislukt");
      return;
    }
    toast.success(
      result.data.outcome === "afgewezen"
        ? "Ronde afgerond: afgewezen"
        : "Ronde afgerond: aangenomen",
    );
    router.refresh();
  }

  async function setOutcome(outcome: "aangenomen" | "afgewezen") {
    setBusy(outcome);
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposal.id}/outcome`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      },
    );
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(
      outcome === "aangenomen"
        ? "Voorstel verklaard als aangenomen"
        : "Voorstel verklaard als afgewezen",
    );
    router.refresh();
  }

  async function onSpawn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!spawnVoteId) return;
    setSpawnLoading(true);
    const form = new FormData(e.currentTarget);
    const result = await apiRequest<{
      error?: string;
      id?: string;
      email?: { sent?: number; configured?: boolean; error?: string };
    }>(`/api/proposals/${proposal.id}/spawn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_vote_id: spawnVoteId,
        title: form.get("title"),
        body: form.get("body"),
        category: form.get("category"),
        voting_days: Number(form.get("voting_days")),
      }),
    });
    setSpawnLoading(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success("Nieuwe stemronde gestart");
    if (result.data.id) router.push(`/voorstellen/${result.data.id}`);
    router.refresh();
  }

  const spawnSource = neeVotes.find((v) => v.id === spawnVoteId) ?? null;

  return (
    <section className="mt-6 rounded-2xl border border-[var(--canopy)]/25 bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-xl font-semibold">Admin</h2>
      <Hint>
        Je wijzigt geen individuele stemmen. Als alle units hebben gestemd, kun
        je de ronde direct afronden. Dan hoeft niemand tot de einddatum te
        wachten. Je kunt de ronde ook formeel aangenomen of afgewezen verklaren,
        of een nieuwe ronde starten op basis van een tegenvoorstel.
      </Hint>

      {proposal.status === "open" && proposal.meeting_status === "collecting" ? (
        <p className="mt-4 rounded-xl border bg-background/70 px-3 py-3 text-sm text-muted-foreground">
          De stemming is gepauzeerd voor groepsoverleg. Afronden kan pas weer
          in de volgende Ja/Nee-ronde.
        </p>
      ) : proposal.status === "open" ? (
        <div className="mt-4 rounded-xl border bg-background/70 px-3 py-3 text-sm">
          {allVotesIn ? (
            <>
              <p>
                Alle investeerder-units hebben gestemd. Je kunt de ronde nu
                afronden. De uitslag volgt de telling.
              </p>
              <Button
                type="button"
                className="mt-3"
                disabled={busy !== null}
                onClick={() => closeNow()}
              >
                {busy === "close" ? "Bezig…" : "Ronde nu afronden"}
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground">
              Nog {missingVotes} unit{missingVotes === 1 ? "" : "s"}{" "}
              {missingVotes === 1 ? "heeft" : "hebben"} niet gestemd. Afronden
              zonder wachten kan zodra alle stemmen binnen zijn.
            </p>
          )}
        </div>
      ) : null}

      {proposal.meeting_status === "collecting" ? null : (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy !== null}
            onClick={() => setOutcome("aangenomen")}
          >
            {busy === "aangenomen" ? "Bezig…" : "Verklaar aangenomen"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy !== null}
            onClick={() => setOutcome("afgewezen")}
          >
            {busy === "afgewezen" ? "Bezig…" : "Verklaar afgewezen"}
          </Button>
        </div>
      )}

      {neeVotes.length > 0 ? (
        <div className="mt-6 space-y-3">
          <h3 className="font-heading text-lg font-semibold">
            Nieuwe ronde vanuit tegenvoorstel
          </h3>
          <ul className="space-y-2">
            {neeVotes.map((vote) => (
              <li
                key={vote.id}
                className="flex flex-col gap-2 rounded-xl border px-3 py-3 text-sm sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-medium">{vote.voter_name || "Lid"}</p>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-muted-foreground">
                    {vote.counter_proposal}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() =>
                    setSpawnVoteId((id) => (id === vote.id ? null : vote.id))
                  }
                >
                  {spawnVoteId === vote.id ? "Sluit formulier" : "Nieuwe ronde"}
                </Button>
              </li>
            ))}
          </ul>

          {spawnSource ? (
            <form
              onSubmit={onSpawn}
              className="mt-4 space-y-3 rounded-xl border bg-background/70 p-4"
            >
              <p className="text-sm text-muted-foreground">
                Pas titel/tekst desgewenst aan. Het oorspronkelijke voorstel wordt
                afgewezen verklaard; stemmen daarop blijven bewaard.
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="spawn_title">Titel</Label>
                  <Input
                    id="spawn_title"
                    name="title"
                    required
                    maxLength={200}
                    defaultValue={`Tegenvoorstel: ${proposal.title}`.slice(
                      0,
                      200,
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="spawn_category">Soort</Label>
                  <select
                    id="spawn_category"
                    name="category"
                    required
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    defaultValue={proposal.category}
                  >
                    <option value="verbetering">Verbetering</option>
                    <option value="investering">Investering</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="spawn_body">Beschrijving</Label>
                <Textarea
                  id="spawn_body"
                  name="body"
                  rows={6}
                  required
                  defaultValue={spawnSource.counter_proposal}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="spawn_days">Stemtermijn (dagen)</Label>
                <Input
                  id="spawn_days"
                  name="voting_days"
                  type="number"
                  min={3}
                  max={30}
                  defaultValue={proposal.voting_days || 14}
                  required
                />
              </div>
              <Button type="submit" disabled={spawnLoading}>
                {spawnLoading ? "Bezig…" : "Start nieuwe stemronde + mail"}
              </Button>
            </form>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
