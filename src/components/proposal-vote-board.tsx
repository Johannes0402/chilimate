import { ProposalCommentList } from "@/components/proposal-comment-list";
import { formatAmsterdamDateTime } from "@/lib/format";
import type {
  ProposalVote,
  ProposalVoteChoice,
  ProposalVoteComment,
} from "@/lib/types";

function choiceLabel(choice: ProposalVoteChoice | "stilzwijgend" | "open") {
  if (choice === "ok") return "Ok / akkoord";
  if (choice === "geen_mening") return "Geen mening (telt als akkoord)";
  if (choice === "groepsoverleg") return "Groepsoverleg benodigd via Portal Call";
  if (choice === "nee") return "Nee / tegen";
  if (choice === "stilzwijgend") return "Stilzwijgend akkoord";
  return "Nog niet gestemd";
}

export function ProposalVoteBoard({
  units,
  votes,
  comments = [],
  isOpen,
  audience,
}: {
  units: Array<{ id: string; display_name: string }>;
  votes: ProposalVote[];
  comments?: ProposalVoteComment[];
  isOpen: boolean;
  audience: "admin" | "investors";
}) {
  const byUnit = new Map(votes.map((v) => [v.investor_id, v]));
  const commentsByUnit = new Map<string, ProposalVoteComment[]>();
  for (const comment of comments) {
    const list = commentsByUnit.get(comment.investor_id) ?? [];
    list.push(comment);
    commentsByUnit.set(comment.investor_id, list);
  }

  return (
    <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-xl font-semibold">Wie heeft gestemd</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {audience === "admin"
          ? "Alleen jij als admin ziet dit tijdens een open ronde. Na afronden ziet elke investeerder dit overzicht."
          : "Na afronden van de stemronde is voor iedereen zichtbaar wie wat stemde."}
      </p>
      <ul className="mt-4 space-y-3">
        {units.map((unit) => {
          const vote = byUnit.get(unit.id);
          const label = vote
            ? choiceLabel(vote.choice)
            : isOpen
              ? "Nog niet gestemd"
              : "Stilzwijgend akkoord";
          return (
            <li
              key={unit.id}
              className="rounded-xl border bg-background/60 px-3 py-3 text-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">{unit.display_name}</p>
                <p className="font-medium">{label}</p>
              </div>
              {vote ? (
                <p className="mt-1 text-muted-foreground">
                  Uitgebracht door {vote.voter_name || "lid"}
                  {vote.updated_at
                    ? ` · ${formatAmsterdamDateTime(vote.updated_at)} (Amsterdamse tijd)`
                    : ""}
                </p>
              ) : (
                <p className="mt-1 text-muted-foreground">
                  {isOpen
                    ? "Deze unit heeft nog geen stem."
                    : "Geen actieve stem vóór de deadline — telt als akkoord."}
                </p>
              )}
              {vote?.choice === "ok" &&
              vote.comment?.trim() ? (
                <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                  Opmerking: {vote.comment}
                </p>
              ) : null}
              {vote?.choice === "nee" && vote.counter_proposal?.trim() ? (
                <p className="mt-2 whitespace-pre-wrap text-muted-foreground">
                  Tegenvoorstel: {vote.counter_proposal}
                </p>
              ) : null}
              <ProposalCommentList comments={commentsByUnit.get(unit.id) ?? []} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
