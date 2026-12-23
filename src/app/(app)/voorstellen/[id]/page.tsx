import Link from "next/link";
import { notFound } from "next/navigation";
import { Hint } from "@/components/hint";
import { ProposalAdminActions } from "@/components/proposal-admin-actions";
import { ProposalCommentForm } from "@/components/proposal-comment-form";
import { ProposalDeleteButton } from "@/components/proposal-delete-button";
import { ProposalCommentList } from "@/components/proposal-comment-list";
import { ProposalKompasChoice } from "@/components/proposal-kompas-choice";
import { ProposalMeetingPanel } from "@/components/proposal-meeting-panel";
import { ProposalVoteBoard } from "@/components/proposal-vote-board";
import { ProposalVoteForm } from "@/components/proposal-vote-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import {
  formatAmsterdamDateTime,
  formatAmsterdamDeadline,
} from "@/lib/format";
import {
  COMMUNITY_OVERLEG_PROPOSAL_ID,
  HOUSING_PROPOSAL_ID,
} from "@/lib/meeting-correction";
import { meetingMajorityNeeded } from "@/lib/proposal-meeting";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  countActiveInvestorUnits,
  getInvestorMembership,
  getProposal,
  getProposalMeetingSlot,
  listActiveInvestorUnits,
  listChildProposals,
  listProposalAttachments,
  listProposalMeetingAdminResponses,
  listProposalMeetingResponses,
  listProposalMeetingSlots,
  listProposalVoteComments,
  listProposalVoteHistory,
  listProposalVotes,
  proposalBallotOpen,
  proposalMeetingOpen,
  tallyProposalVotes,
} from "@/lib/queries";

function categoryLabel(category: string) {
  return category === "investering" ? "Investering" : "Verbetering";
}

function choiceLabel(choice: string) {
  if (choice === "ok") return "Ok / akkoord";
  if (choice === "geen_mening") return "Geen mening (telt als akkoord)";
  if (choice === "groepsoverleg") return "Groepsoverleg benodigd via Portal Call";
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

  const isAdmin = user?.role === "admin";
  const membership = user ? await getInvestorMembership(user.id) : null;
  const [votes, comments, attachments, activeUnits, children, units, history] =
    await Promise.all([
      listProposalVotes(id),
      listProposalVoteComments(id),
      listProposalAttachments(id),
      countActiveInvestorUnits(),
      listChildProposals(id),
      listActiveInvestorUnits(),
      listProposalVoteHistory(id),
    ]);
  const meetingOpen = proposalMeetingOpen(proposal);
  const [meetingSlots, meetingResponses, adminMeetingResponses] = meetingOpen
    ? await Promise.all([
        listProposalMeetingSlots(id, proposal.vote_round),
        listProposalMeetingResponses(id, proposal.vote_round),
        listProposalMeetingAdminResponses(id, proposal.vote_round),
      ])
    : [[], [], []];
  const myMeeting = membership
    ? meetingResponses.find((row) => row.investor_id === membership.investor_id)
    : isAdmin
      ? adminMeetingResponses.find((row) => row.user_id === user?.id)
      : undefined;
  const adminAnswered = Boolean(myMeeting);
  const neededMeetingResponses = meetingMajorityNeeded(activeUnits);
  const chosenSlot = proposal.meeting_chosen_slot_id
    ? await getProposalMeetingSlot(proposal.meeting_chosen_slot_id)
    : null;
  const myVote = membership
    ? (votes.find((v) => v.investor_id === membership.investor_id) ?? null)
    : null;
  const myComments = membership
    ? comments.filter((comment) => comment.investor_id === membership.investor_id)
    : [];
  const isOpen = proposalBallotOpen(proposal) || meetingOpen;
  const ballotOpen = proposalBallotOpen(proposal);
  const showVoteBoard = isAdmin || proposal.status === "closed";
  const showTally = !isOpen;
  const tally = showTally
    ? tallyProposalVotes(votes, activeUnits)
    : null;
  const votedUnitIds = new Set(votes.map((vote) => vote.investor_id));
  const missingVotes = units.filter((unit) => !votedUnitIds.has(unit.id)).length;
  const allVotesIn = units.length > 0 && missingVotes === 0;
  const neeVotes = votes.filter((v) => v.choice === "nee");
  const supportComments = votes.filter(
    (v) =>
      v.choice === "ok" &&
      (v.comment ?? "").trim().length > 0,
  );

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
        ) : meetingOpen ? (
          <Badge variant="secondary">Gepauzeerd voor groepsoverleg</Badge>
        ) : (
          <Badge variant="secondary">Open voor stemming</Badge>
        )}
        {proposal.outcome_source === "admin" ? (
          <Badge variant="outline">Door admin vastgesteld</Badge>
        ) : null}
      </div>

      <h1 className="font-heading mt-2 text-3xl font-semibold">
        {proposal.title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {proposal.author_name ? `Ingediend door ${proposal.author_name} · ` : ""}
        {meetingOpen
          ? "De Ja/Nee-stemming is gepauzeerd voor groepsoverleg. Deze ronde sluit niet op de oude deadline."
          : `Stemtermijn tot ${formatAmsterdamDeadline(proposal.ends_at)} (${proposal.voting_days} dagen)`}
      </p>
      {chosenSlot && !meetingOpen ? (
        <p className="mt-1 text-sm">
          Gekozen overlegmoment:{" "}
          <strong>{formatAmsterdamDateTime(chosenSlot.starts_at)}</strong>{" "}
          (Amsterdamse tijd).{" "}
          <Link
            href={`/online-overleg/${proposal.id}`}
            className="underline underline-offset-2"
          >
            Open het online overleg
          </Link>
        </p>
      ) : null}
      {proposal.id === HOUSING_PROPOSAL_ID && !chosenSlot && !meetingOpen ? (
        <p className="mt-2 text-sm leading-relaxed">
          Het moment van 28 december om 12:27 is vervallen. Het overleg over dit
          voorstel nemen we mee in{" "}
          <Link
            href={`/voorstellen/${COMMUNITY_OVERLEG_PROPOSAL_ID}`}
            className="underline underline-offset-2"
          >
            Community Online Overleg
          </Link>
          . Ferry kan alleen op 28 december om 18:11 Amsterdamse tijd. Als dat
          iedereen schikt, houden we die datum aan.
        </p>
      ) : null}
      {proposal.id === COMMUNITY_OVERLEG_PROPOSAL_ID && chosenSlot && !meetingOpen ? (
        <p className="mt-2 text-sm leading-relaxed">
          Het overleg over het woonvoorstel nemen we hierin mee. Ferry kan
          alleen op 28 december om 18:11 Amsterdamse tijd. Als dat iedereen
          schikt, houden we die datum aan.
        </p>
      ) : null}
      {proposal.parent_proposal_id ? (
        <p className="mt-2 text-sm">
          Vervolg op:{" "}
          <Link
            href={`/voorstellen/${proposal.parent_proposal_id}`}
            className="underline underline-offset-2"
          >
            {proposal.parent_title || "vorig voorstel"}
          </Link>
        </p>
      ) : null}
      {proposal.outcome_source === "admin" && proposal.outcome_set_by_name ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Uitslag vastgesteld door {proposal.outcome_set_by_name}
          {proposal.outcome_set_at
            ? ` · ${formatAmsterdamDateTime(proposal.outcome_set_at)} (Amsterdamse tijd)`
            : ""}
        </p>
      ) : null}

      <article className="mt-6 whitespace-pre-wrap rounded-2xl border bg-card/90 p-5 text-sm leading-relaxed shadow-sm">
        {proposal.body}
      </article>

      {attachments.length > 0 ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Bijlage</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Deze bijlage is zichtbaar voor alle investeerders.
          </p>
          <ul className="mt-3 space-y-4">
            {attachments.map((attachment) => {
              const href = `/api/proposals/${proposal.id}/attachments/${attachment.id}`;
              const isImage = attachment.mime_type.startsWith("image/");
              return (
                <li key={attachment.id}>
                  {isImage ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={href}
                        alt={attachment.filename}
                        className="max-h-96 w-full rounded-xl border object-contain bg-background"
                      />
                    </a>
                  ) : null}
                  <p className="mt-2 text-sm">
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
                    >
                      {attachment.filename}
                    </a>
                    <span className="text-muted-foreground">
                      {" "}
                      · {Math.max(1, Math.round(attachment.size_bytes / 1024))} KB
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {meetingOpen ? (
        <ProposalMeetingPanel
          proposalId={proposal.id}
          slots={meetingSlots}
          responses={meetingResponses}
          adminResponses={adminMeetingResponses}
          mySlotIds={myMeeting?.slot_ids ?? []}
          myNoneAvailable={Boolean(myMeeting?.none_available)}
          canAnswer={Boolean(membership) || isAdmin}
          answerAsAdmin={isAdmin && !membership}
          canSchedule={isAdmin}
          adminAnswered={adminAnswered}
          answeredCount={meetingResponses.length}
          unitCount={activeUnits}
          neededCount={neededMeetingResponses}
        />
      ) : null}

      {ballotOpen ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Stemmen</h2>
          <Hint>
            Één stem per investeerder-unit (zoals op Investeerders). Partners
            in één unit (bijv. Ferry/Yashodra) delen die stem — als de een
            gestemd heeft, is dat de stem van jullie unit.
          </Hint>
          <p className="mt-3 rounded-xl border bg-background/70 px-3 py-3 text-sm leading-relaxed">
            De unit houdt één stem. Als die stem er al is, zien de andere
            unitleden wat er gestemd is en door wie. Zij kunnen daarna nog een
            extra opmerking toevoegen. Dat is geen tweede stem.
          </p>
          {membership ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Jouw unit: <strong>{membership.investor_name}</strong>
            </p>
          ) : isAdmin ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Je bent admin zonder investeerder-unit: je hebt{" "}
              <strong>geen stemrecht</strong>, maar ziet hier wel het volledige
              stembiljet (voorvertoning).
            </p>
          ) : (
            <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">
              Je account is niet gekoppeld aan een investeerder-unit. Stemmen
              kan pas nadat een admin je koppelt onder Beheer.
            </p>
          )}
          {ballotOpen && allVotesIn ? (
            <p className="mt-2 text-sm">
              Alle units hebben gestemd. Een admin kan de ronde nu afronden,
              zonder te wachten tot de einddatum.
            </p>
          ) : null}
          {myVote ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Unitstem: <strong>{choiceLabel(myVote.choice)}</strong>
              {myVote.voter_name
                ? ` (uitgebracht door ${myVote.voter_name})`
                : ""}
            </p>
          ) : null}
          {myVote?.choice === "ok" && myVote.comment?.trim() ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Opmerking van jullie unit: {myVote.comment}
            </p>
          ) : null}
          {myVote ? (
            <div className="mt-4">
              <h3 className="font-heading text-lg font-semibold">
                Extra opmerkingen van jullie unit
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                De stem is al uitgebracht. Andere leden van dezelfde unit
                kunnen hier nog een opmerking toevoegen. Dat verandert de stem
                niet.
              </p>
              {myComments.length > 0 ? (
                <ProposalCommentList comments={myComments} />
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Nog geen extra opmerkingen.
                </p>
              )}
              <ProposalCommentForm proposalId={proposal.id} />
            </div>
          ) : null}
          <div className="mt-4">
            {membership ? (
              <ProposalVoteForm
                proposalId={proposal.id}
                initialChoice={myVote?.choice}
                initialCounter={myVote?.counter_proposal}
                initialComment={myVote?.comment}
                unitName={membership.investor_name ?? undefined}
              />
            ) : isAdmin ? (
              <ProposalVoteForm
                proposalId={proposal.id}
                previewOnly
              />
            ) : null}
          </div>
        </section>
      ) : meetingOpen ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Tijdens het groepsoverleg</h2>
          <p className="mt-2 text-sm leading-relaxed">
            Stilte telt nu niet als akkoord. Geef eerst aan op welke data jullie
            kunnen voor de Portal Call. Een admin zet de datum pas vast als er
            genoeg reacties zijn. Daarna begint een nieuwe Ja/Nee-ronde.
          </p>
          {myVote ? (
            <p className="mt-2 text-sm text-muted-foreground">
              Vorige unitstem in deze ronde:{" "}
              <strong>{choiceLabel(myVote.choice)}</strong>. Die blijft
              zichtbaar in de geschiedenis zodra de nieuwe ronde start.
            </p>
          ) : null}
          {myVote && membership ? (
            <div className="mt-4">
              <h3 className="font-heading text-lg font-semibold">
                Extra opmerkingen van jullie unit
              </h3>
              {myComments.length > 0 ? (
                <ProposalCommentList comments={myComments} />
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Nog geen extra opmerkingen.
                </p>
              )}
              <ProposalCommentForm proposalId={proposal.id} />
            </div>
          ) : null}
        </section>
      ) : (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Uitslag</h2>
          <Hint>
            Telling per investeerder-unit (niet per login). Ok en stilzwijgend
            akkoord tellen samen als steun. Een oude stem Geen mening telt nog
            als akkoord. Groepsoverleg telt niet als Ja en niet als Nee. Een
            admin kan de ronde formeel aangenomen of afgewezen verklaren zonder
            stemmen te wijzigen.
          </Hint>
          {tally ? (
            <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <li className="rounded-xl border px-3 py-2">
                Ok / akkoord: <strong>{tally.ok}</strong>
              </li>
              {tally.geen_mening > 0 ? (
                <li className="rounded-xl border px-3 py-2">
                  Geen mening (oude stem, telt als akkoord):{" "}
                  <strong>{tally.geen_mening}</strong>
                </li>
              ) : null}
              {tally.groepsoverleg > 0 ? (
                <li className="rounded-xl border px-3 py-2">
                  Groepsoverleg: <strong>{tally.groepsoverleg}</strong>
                </li>
              ) : null}
              <li className="rounded-xl border px-3 py-2">
                Stilzwijgend akkoord: <strong>{tally.stilzwijgend}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2">
                Nee / tegen: <strong>{tally.nee}</strong>
              </li>
              <li className="rounded-xl border px-3 py-2 sm:col-span-2">
                Steun totaal (Ok + oude geen mening + stilzwijgend):{" "}
                <strong>{tally.akkoord_total}</strong> van{" "}
                {tally.active_units} investeerder-units
              </li>
            </ul>
          ) : null}

          <div className="mt-4 rounded-xl border px-3 py-3 text-sm">
            <p className="font-medium">Formele uitslag</p>
            {proposal.outcome_source === "admin" ? (
              <p className="mt-1 text-muted-foreground">
                {proposal.outcome_set_by_name || "Een admin"} heeft de ronde{" "}
                {proposal.outcome === "aangenomen"
                  ? "aangenomen"
                  : proposal.outcome === "afgewezen"
                    ? "afgewezen"
                    : "gesloten"}{" "}
                verklaard
                {proposal.outcome_set_at
                  ? ` op ${formatAmsterdamDateTime(proposal.outcome_set_at)} (Amsterdamse tijd)`
                  : ""}
                . De stemmen zelf zijn niet gewijzigd. De telling hierboven
                blijft de automatische uitslag.
              </p>
            ) : (
              <p className="mt-1 text-muted-foreground">
                {proposal.outcome_set_by_name
                  ? `${proposal.outcome_set_by_name} heeft de ronde afgerond omdat alle stemmen binnen waren. `
                  : ""}
                Op basis van de telling is dit voorstel{" "}
                {proposal.outcome === "aangenomen"
                  ? "aangenomen"
                  : proposal.outcome === "afgewezen"
                    ? "afgewezen"
                    : "gesloten"}
                . Steun is Ok, een oude stem Geen mening en stilzwijgend akkoord samen. Als
                die steun groter is dan het aantal Nee-stemmen, is het
                voorstel aangenomen.
              </p>
            )}
          </div>

          {supportComments.length > 0 ? (
            <div className="mt-6">
              <h3 className="font-heading text-lg font-semibold">
                Opmerkingen bij akkoord
              </h3>
              <ul className="mt-3 space-y-3">
                {supportComments.map((vote) => (
                  <li
                    key={vote.id}
                    className="rounded-xl border bg-background/60 px-3 py-3 text-sm"
                  >
                    <p className="font-medium">
                      {vote.investor_name || "Unit"}
                      {vote.voter_name ? ` · via ${vote.voter_name}` : ""}
                      {` · ${choiceLabel(vote.choice)}`}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {vote.comment}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {comments.length > 0 ? (
            <div className="mt-6">
              <h3 className="font-heading text-lg font-semibold">
                Extra opmerkingen van unitleden
              </h3>
              <ul className="mt-3 space-y-3">
                {comments.map((comment) => (
                  <li
                    key={comment.id}
                    className="rounded-xl border bg-background/60 px-3 py-3 text-sm"
                  >
                    <p className="font-medium">
                      {comment.investor_name || "Unit"}
                      {comment.author_name ? ` · ${comment.author_name}` : ""}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                      {comment.body}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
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
                      {vote.investor_name || "Unit"}
                      {vote.voter_name ? ` · via ${vote.voter_name}` : ""}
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

      {history.length > 0 ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">
            Eerdere stemrondes
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            {history.map((vote) => (
              <li key={`${vote.vote_round}-${vote.id}`} className="rounded-xl border px-3 py-2">
                Ronde {vote.vote_round}: {vote.investor_name || "Unit"} ·{" "}
                {choiceLabel(vote.choice)}
                {vote.voter_name ? ` · ${vote.voter_name}` : ""}
                {vote.comment?.trim() ? ` — ${vote.comment.trim()}` : ""}
                {vote.counter_proposal?.trim()
                  ? ` — tegenvoorstel: ${vote.counter_proposal.trim()}`
                  : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {showVoteBoard ? (
        <ProposalVoteBoard
          units={units}
          votes={votes}
          comments={comments}
          isOpen={isOpen}
          audience={isAdmin && isOpen ? "admin" : "investors"}
        />
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">
          {meetingOpen
            ? "Tijdens het groepsoverleg geef je aan op welke data je kunt. De Ja/Nee-stemmen van deze ronde blijven tot de nieuwe ronde alleen voor admins zichtbaar."
            : "Tijdens de open stemronde zie je of jouw unit al gestemd heeft, en kun je als unitlid nog een opmerking toevoegen. Wie wat stemde, wordt zichtbaar na afronden — admins zien het al tijdens de ronde."}
        </p>
      )}

      {children.length > 0 ? (
        <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-lg font-semibold">
            Vervolgrondes
          </h2>
          <ul className="mt-3 space-y-2 text-sm">
            {children.map((child) => (
              <li key={child.id}>
                <Link
                  href={`/voorstellen/${child.id}`}
                  className="underline underline-offset-2"
                >
                  {child.title}
                </Link>
                <span className="text-muted-foreground">
                  {" "}
                  · {child.status === "open" ? "open" : child.outcome || "gesloten"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {proposal.status === "closed" &&
      proposal.outcome === "aangenomen" &&
      proposal.kompas_choice === "recorded" &&
      !isAdmin ? (
        <p className="mt-6 text-sm">
          Deze afspraak staat in het{" "}
          <Link href="/kompas" className="underline underline-offset-2">
            Kompas
          </Link>
          .
        </p>
      ) : null}

      {isAdmin || proposal.author_id === user?.id ? (
        <section className="mt-6 rounded-2xl border border-destructive/30 bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Verwijderen</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Verwijder dit voorstel als het niet compleet of niet correct is
            ingediend. Stemmen, opmerkingen en de bijlage verdwijnen mee.
          </p>
          <div className="mt-3">
            <ProposalDeleteButton
              proposalId={proposal.id}
              title={proposal.title}
              voteCount={proposal.vote_count ?? 0}
              redirectToList
            />
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <ProposalAdminActions
          proposal={proposal}
          neeVotes={neeVotes}
          allVotesIn={allVotesIn}
          missingVotes={missingVotes}
        />
      ) : null}

      {isAdmin &&
      proposal.status === "closed" &&
      proposal.outcome === "aangenomen" ? (
        <ProposalKompasChoice proposal={proposal} />
      ) : null}
    </div>
  );
}
