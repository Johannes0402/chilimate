import Link from "next/link";
import { notFound } from "next/navigation";
import { Hint } from "@/components/hint";
import { ProposalVoteForm } from "@/components/proposal-vote-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  countActiveUsers,
  getProposal,
  listProposalVotes,
  tallyProposalVotes,
} from "@/lib/queries";

function categoryLabel(category: string) {
  return category === "investering" ? "Investering" : "Verbetering";
}

function choiceLabel(choice: string) {
  if (choice === "ok") return "Ok / akkoord";
  if (choice === "geen_mening") return "Geen mening";
  if (choice === "nee") return "Nee / tegen";
  return choice;
}

export default async function ProposalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  const { id } = await params;

  try {
    await processProposalJobs();
  } catch (error) {
    console.error("proposal jobs (detail) failed", error);
  }

  const proposal = await getProposal(id, user?.id);
  if (!proposal) notFound();

  const [votes, activeMembers] = await Promise.all([
    listProposalVotes(id),
    countActiveUsers(),
  ]);
  const myVote = votes.find((v) => v.user_id === user?.id) ?? null;
  const isOpen =
    proposal.status === "open" &&
    new Date(proposal.ends_at).getTime() > Date.now();
  const showTally = !isOpen;
  const tally = showTally
    ? tallyProposalVotes(votes, activeMembers)
    : null;
  const neeVotes = votes.filter((v) => v.choice === "nee");

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" className="mb-4 px-0">
        <Link href="/voorstellen">← Alle voorstellen</Link>
      </Button>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{categoryLabel(proposal.category)}</Badge>
        {proposal.status === "closed" ? (
          <Badge
            variant={
              proposal.outcome === "aangenomen" ? "default" : "secondary"
            }
          >
            {proposal.outcome === "aangenomen"
              ? "Aangenomen"
              : proposal.outcome === "afgewezen"
                ? "Afgewezen"
                : "Gesloten"}
          </Badge>
        ) : (
          <Badge variant="secondary">Open voor stemming</Badge>
        )}
      </div>

      <h1 className="font-heading mt-2 text-3xl font-semibold">
        {proposal.title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {proposal.author_name ? `Ingediend door ${proposal.author_name} · ` : ""}
        Stemtermijn tot {formatDateTime(proposal.ends_at)} (
        {proposal.voting_days} dagen)
      </p>

      <article className="mt-6 whitespace-pre-wrap rounded-2xl border bg-card/90 p-5 text-sm leading-relaxed shadow-sm">
        {proposal.body}
      </article>

      {isOpen ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Stemmen</h2>
          {myVote ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Je huidige stem: <strong>{choiceLabel(myVote.choice)}</strong>
            </p>
          ) : null}
          <div className="mt-4">
            <ProposalVoteForm
              proposalId={proposal.id}
              initialChoice={myVote?.choice}
              initialCounter={myVote?.counter_proposal}
            />
          </div>
        </section>
      ) : (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Uitslag</h2>
          <Hint>
            Ok, Geen mening en stilzwijgend akkoord tellen samen als steun. Bij
            gelijkspel of meer Nee is het voorstel afgewezen.
          </Hint>
          {tally ? (
            <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <li className="rounded-xl border px-3 py-2">
                Ok / akkoord: <strong>{tally.ok}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2">
                Geen mening: <strong>{tally.geen_mening}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2">
                Stilzwijgend akkoord: <strong>{tally.stilzwijgend}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2">
                Nee / tegen: <strong>{tally.nee}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2 sm:col-span-2">
                Steun totaal (Ok + geen mening + stilzwijgend):{" "}
                <strong>{tally.akkoord_total}</strong> van{" "}
                {tally.active_members} actieve leden
              </li>
            </ul>
          ) : null}

          {neeVotes.length > 0 ? (
            <div className="mt-6">
              <h3 className="font-heading text-lg font-semibold">
                Tegenvoorstellen
              </h3>
              <ul className="mt-3 space-y-3">
                {neeVotes.map((vote) => (
                  <li
                    key={vote.id}
                    className="rounded-xl border bg-background/60 px-3 py-3 text-sm"
                  >
                    <p className="font-medium">
                      {vote.voter_name || "Lid"}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {vote.counter_proposal}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
