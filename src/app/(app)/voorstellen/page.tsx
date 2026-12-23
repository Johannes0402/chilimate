import Link from "next/link";
import { PageIntro, Hint } from "@/components/hint";
import { ProposalDeleteButton } from "@/components/proposal-delete-button";
import { ProposalForm } from "@/components/proposal-form";
import { ProposalTimeLeft } from "@/components/proposal-time-left";
import { proposalCardToneClass, proposalTimeLeft } from "@/lib/proposal-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { formatAmsterdamDeadline } from "@/lib/format";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  countActiveInvestorUnits,
  getInvestorMembership,
  listAllProposalVoteSummaries,
  listProposals,
  type ProposalVoteSummary,
} from "@/lib/queries";
import type { Proposal } from "@/lib/types";

function choiceShort(choice: ProposalVoteSummary["choice"]) {
  if (choice === "ok") return "Ok";
  if (choice === "geen_mening") return "Geen mening (oude stem, telt als akkoord)";
  if (choice === "groepsoverleg") return "Groepsoverleg";
  return "Nee";
}

function categoryLabel(category: Proposal["category"]) {
  return category === "investering" ? "Investering" : "Verbetering";
}

function outcomeLabel(proposal: Proposal) {
  if (proposal.status !== "closed") return null;
  if (proposal.outcome === "aangenomen") return "Aangenomen";
  if (proposal.outcome === "afgewezen") return "Afgewezen";
  return "Gesloten";
}

function ProposalCard({
  proposal,
  hasVoteRight,
  canGivePreference,
  voteLines,
  activeUnits,
  nowIso,
  canDelete,
}: {
  proposal: Proposal;
  hasVoteRight: boolean;
  canGivePreference: boolean;
  voteLines?: ProposalVoteSummary[];
  activeUnits: number;
  nowIso: string;
  canDelete: boolean;
}) {
  const meetingOpen =
    proposal.status === "open" && proposal.meeting_status === "collecting";
  const allVotesIn =
    proposal.status === "open" &&
    !meetingOpen &&
    activeUnits > 0 &&
    (proposal.vote_count ?? 0) >= activeUnits;
  const outcome = outcomeLabel(proposal);
  const unitVoted = Boolean(proposal.my_choice);
  const meetingAnswered = Boolean(proposal.my_meeting_answered);
  const openTone =
    proposal.status === "open" && !meetingOpen && !unitVoted
      ? proposalTimeLeft(proposal.starts_at, proposal.ends_at, Date.parse(nowIso))
          .tone
      : null;
  return (
    <div
      className={`rounded-2xl border bg-card/90 p-5 shadow-sm transition hover:border-[var(--canopy)]/40 ${
        openTone ? proposalCardToneClass(openTone) : ""
      }`}
    >
    <Link href={`/voorstellen/${proposal.id}`} className="block">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{categoryLabel(proposal.category)}</Badge>
        {outcome ? (
          <Badge
            variant={
              proposal.outcome === "aangenomen" ? "default" : "secondary"
            }
          >
            {outcome}
          </Badge>
        ) : meetingOpen ? (
          <Badge variant="secondary">Groepsoverleg</Badge>
        ) : (
          <Badge variant="secondary">Open</Badge>
        )}
        {meetingOpen && canGivePreference && !meetingAnswered ? (
          <span className="rounded-full bg-[#fff1e0] px-2 py-0.5 text-xs font-medium text-[#6b3408]">
            Beschikbaarheid nodig
          </span>
        ) : proposal.status === "open" && !meetingOpen && !unitVoted ? (
          hasVoteRight ? (
            <span className="rounded-full bg-[#fff1e0] px-2 py-0.5 text-xs font-medium text-[#6b3408]">
              Nog niet gestemd
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">Geen stemrecht</span>
          )
        ) : proposal.my_choice && proposal.status !== "open" ? (
          <span className="text-xs text-muted-foreground">
            Jullie unit heeft gestemd
          </span>
        ) : null}
      </div>
      <h2 className="font-heading mt-2 text-lg font-semibold">{proposal.title}</h2>
      {meetingOpen ? (
        <div className="mt-3 rounded-xl border border-[#b86a1a]/35 bg-[#fff4e8] px-3 py-2.5">
          <p className="text-sm font-semibold text-[#6b3408]">
            Gepauzeerd voor groepsoverleg
          </p>
          <p className="mt-0.5 text-xs text-[#6b3408]">
            {meetingAnswered
              ? hasVoteRight
                ? "Jullie beschikbaarheid is doorgegeven. De Ja/Nee-stemming start opnieuw na de datum van de Portal Call."
                : "Jouw beschikbaarheid is doorgegeven. De datum kan vast als genoeg units hebben gereageerd."
              : hasVoteRight
                ? "Geef aan op welke van de 3 data jullie unit kan voor de Portal Call."
                : "Geef aan op welke van de 3 data jij kunt voor de Portal Call."}
          </p>
        </div>
      ) : proposal.status === "open" && unitVoted ? (
        <div className="mt-3 rounded-xl border border-[#1f5c45]/35 bg-[#e7f4ec] px-3 py-2.5">
          <p className="text-sm font-semibold text-[#143d2e]">
            Je stem is verwerkt, dank je.
          </p>
          <p className="mt-0.5 text-xs text-[#143d2e]">
            Je kunt nog een opmerking toevoegen. Dat verandert de stem niet.
          </p>
        </div>
      ) : proposal.status === "open" ? (
        <ProposalTimeLeft
          startsAt={proposal.starts_at}
          endsAt={proposal.ends_at}
          nowIso={nowIso}
        />
      ) : null}
      <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
        {proposal.body}
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        {proposal.author_name ? `Door ${proposal.author_name} · ` : ""}
        {meetingOpen
          ? "Ja/Nee-stemming gepauzeerd"
          : `Stemtermijn tot ${formatAmsterdamDeadline(proposal.ends_at)}`}
        {typeof proposal.vote_count === "number"
          ? ` · ${proposal.vote_count} stem${proposal.vote_count === 1 ? "" : "men"}`
          : ""}
        {proposal.attachment_count ? " · met bijlage" : ""}
      </p>
      {allVotesIn ? (
        <p className="mt-2 text-xs text-[var(--canopy)]">
          Alle stemmen zijn binnen. Een admin kan de ronde nu afronden.
        </p>
      ) : null}
      {voteLines && voteLines.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {voteLines.map((line) => (
            <li key={`${line.proposal_id}-${line.investor_name}`}>
              {line.investor_name}: {choiceShort(line.choice)}
              {line.voter_name ? ` (${line.voter_name})` : ""}
              {line.comment?.trim() ? ` — ${line.comment.trim()}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <Button variant="link" className="mt-2 h-auto px-0">
        {meetingOpen
          ? canGivePreference
            ? meetingAnswered
              ? "Bekijk groepsoverleg →"
              : "Geef beschikbaarheid door →"
            : "Bekijk groepsoverleg →"
          : proposal.status === "open"
            ? hasVoteRight
              ? proposal.my_choice
                ? "Bekijk stem en voeg een opmerking toe →"
                : "Bekijk en stem →"
              : "Bekijk voorstel →"
            : "Bekijk uitslag →"}
      </Button>
    </Link>
      {canDelete ? (
        <div className="mt-3">
          <ProposalDeleteButton
            proposalId={proposal.id}
            title={proposal.title}
            voteCount={proposal.vote_count ?? 0}
          />
        </div>
      ) : null}
    </div>
  );
}

export default async function ProposalsPage() {
  const user = await getSessionUser();
  try {
    await processProposalJobs();
  } catch (error) {
    console.error("proposal jobs (list page) failed", error);
  }
  const isAdmin = user?.role === "admin";
  const [proposals, membership, voteSummaries, activeUnits] = await Promise.all([
    listProposals(user?.id),
    user ? getInvestorMembership(user.id) : Promise.resolve(null),
    listAllProposalVoteSummaries(),
    countActiveInvestorUnits(),
  ]);
  const hasVoteRight = Boolean(membership);
  const votesByProposal = new Map<string, ProposalVoteSummary[]>();
  for (const line of voteSummaries) {
    const list = votesByProposal.get(line.proposal_id) ?? [];
    list.push(line);
    votesByProposal.set(line.proposal_id, list);
  }
  const open = proposals.filter((p) => p.status === "open");
  const closed = proposals.filter((p) => p.status === "closed");
  const nowIso = new Date().toISOString();

  return (
    <div>
      <PageIntro
        title="Voorstellen"
        description="Dien een verbeter- of investeringsvoorstel in. Stemmen gaat per investeerder-unit (zoals Ferry/Yashodra = één stem). Niet stemmen telt stilzwijgend als akkoord. Groepsoverleg is geen Ja en geen Nee."
        hint="Partners in één unit delen één stem — geen dubbele stemmen. Bij Ok kun je optioneel een opmerking meegeven. Bij Nee is een tegenvoorstel verplicht. Dat veld is niet om de Nee te onderbouwen, maar om te zeggen wat jullie in plaats daarvan voorstellen. Bij groepsoverleg vult de aanvrager 3 momenten voor de Portal Call in; daarna geven units en admins hun beschikbaarheid door. Een admin zet de datum vast als genoeg units hebben gereageerd, en daarna begint de stemming opnieuw. Bij het indienen kun je een bijlage meesturen; die kunnen alle investeerders openen. Halverwege krijgen units die nog niet stemden een herinnering. Deadlines staan in Amsterdamse tijd."
      />
      <p className="mb-6 rounded-xl border bg-card/90 px-4 py-3 text-sm leading-relaxed">
        Elke investeerder-unit heeft één stem. Heeft iemand uit jullie unit al
        gestemd, dan zien de andere unitleden die stem. Zij kunnen daarna nog
        een eigen opmerking toevoegen. Die opmerking verandert de stem niet.
      </p>

      <p className="mb-6 text-sm">
        <a href="#nieuw-voorstel" className="underline underline-offset-2">
          Voorstel indienen
        </a>
      </p>

      {!hasVoteRight && user?.role === "admin" ? (
        <p className="mb-6 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Je bent admin zonder investeerder-unit: je hebt geen stemrecht, maar
          kunt alles bekijken (inclusief voorvertoning van het stembiljet) en
          admin-acties doen. Bij een Portal Call geef je wel je eigen
          beschikbaarheid door.
        </p>
      ) : null}

      {!hasVoteRight && user && user.role !== "admin" ? (
        <p className="mb-6 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Je account hoort niet bij een investeerder-unit, dus je hebt geen
          stemrecht. Je kunt voorstellen wel lezen.
        </p>
      ) : null}

      <section>
        <h2 className="font-heading text-xl font-semibold">Open</h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          Per voorstel zie je hoe lang er nog gestemd kan worden. Groen is de
          eerste helft, oranje begint na de eerste helft, rood zijn de laatste
          3 dagen.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {open.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Geen openstaande voorstellen.
            </p>
          ) : (
            open.map((proposal) => (
              <ProposalCard
                key={proposal.id}
                proposal={proposal}
                hasVoteRight={hasVoteRight}
                canGivePreference={hasVoteRight || isAdmin}
                voteLines={
                  isAdmin ? votesByProposal.get(proposal.id) : undefined
                }
                activeUnits={activeUnits}
                nowIso={nowIso}
                canDelete={
                  Boolean(user) &&
                  (isAdmin || proposal.author_id === user?.id)
                }
              />
            ))
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-heading text-xl font-semibold">Afgerond</h2>
        <Hint>
          Verlopen voorstellen blijven hier zichtbaar, inclusief uitslag en
          tegenvoorstellen.
        </Hint>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {closed.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nog geen afgeronde voorstellen.
            </p>
          ) : (
            closed.map((proposal) => (
              <ProposalCard
                key={proposal.id}
                proposal={proposal}
                hasVoteRight={hasVoteRight}
                canGivePreference={hasVoteRight || isAdmin}
                voteLines={votesByProposal.get(proposal.id)}
                activeUnits={activeUnits}
                nowIso={nowIso}
                canDelete={
                  Boolean(user) &&
                  (isAdmin || proposal.author_id === user?.id)
                }
              />
            ))
          )}
        </div>
      </section>

      <div className="mt-10" id="nieuw-voorstel">
        <ProposalForm />
      </div>
    </div>
  );
}
