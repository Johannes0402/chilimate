import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendPortalCallAvailabilityEmails } from "@/lib/email";
import { newId } from "@/lib/ids";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  parseMeetingSlots,
  startGroupMeeting,
} from "@/lib/proposal-meeting";
import {
  getInvestorMembership,
  getProposal,
  isValidProposalChoice,
  listProposalMeetingSlots,
  proposalBallotOpen,
  proposalMeetingOpen,
} from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

async function processJobsSafe() {
  try {
    await processProposalJobs();
  } catch (error) {
    console.error("proposal jobs (vote) failed", error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const { id } = await context.params;

    await processJobsSafe();

    let body: {
      choice?: string;
      counter_proposal?: string;
      comment?: string;
      slots?: unknown;
    };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    if (!isValidProposalChoice(body.choice)) {
      return NextResponse.json(
        { error: "Kies Ok, Nee of Groepsoverleg." },
        { status: 400 },
      );
    }
    const choice = body.choice;
    const counter = (body.counter_proposal ?? "").trim().slice(0, 5_000);
    const comment = (body.comment ?? "").trim().slice(0, 5_000);
    if (choice === "nee" && !counter) {
      return NextResponse.json(
        { error: "Bij Nee is een tegenvoorstel verplicht. Beschrijf wat jullie in plaats daarvan voorstellen, niet waarom jullie tegen zijn." },
        { status: 400 },
      );
    }

    const membership = await getInvestorMembership(user.id);
    if (!membership) {
      return NextResponse.json(
        {
          error:
            "Je account is niet gekoppeld aan een investeerder-unit. Vraag een admin om je te koppelen (één stem per unit, bijv. Ferry/Yashodra).",
        },
        { status: 403 },
      );
    }

    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }
    if (proposal.status !== "open") {
      return NextResponse.json(
        { error: "Dit voorstel is al gesloten." },
        { status: 409 },
      );
    }
    if (proposalMeetingOpen(proposal) && choice !== "groepsoverleg") {
      return NextResponse.json(
        { error: "De stemming is gepauzeerd voor groepsoverleg." },
        { status: 409 },
      );
    }
    if (!proposalMeetingOpen(proposal) && !proposalBallotOpen(proposal)) {
      await processJobsSafe();
      return NextResponse.json(
        { error: "De stemtermijn is verlopen." },
        { status: 409 },
      );
    }

    let mail: { sent: number; error?: string } | undefined;
    if (choice === "groepsoverleg") {
      const existing = await listProposalMeetingSlots(id, proposal.vote_round);
      if (existing.length === 0) {
        const slots = parseMeetingSlots(body.slots);
        if ("error" in slots) {
          return NextResponse.json({ error: slots.error }, { status: 400 });
        }
        const started = await startGroupMeeting({
          proposalId: id,
          voteRound: proposal.vote_round,
          investorId: membership.investor_id,
          slots,
        });
        if (started.started) {
          try {
            const result = await sendPortalCallAvailabilityEmails({
              proposalId: id,
              title: proposal.title,
              slots: started.slots.map((slot) => slot.starts_at),
              actor: user,
            });
            mail = { sent: result.sent, error: result.error };
          } catch (error) {
            console.error("portal call mail failed", error);
            mail = {
              sent: 0,
              error: "Groepsoverleg opgeslagen; e-mail mislukt.",
            };
          }
        }
      }
    }

    const voteId = newId();
    await sql(
      `insert into proposal_votes
        (id, proposal_id, user_id, investor_id, choice, counter_proposal, comment, created_at, updated_at)
       values ($1::text, $2::text, $3::text, $4::text, $5::text, $6::text, $7::text, now(), now())
       on conflict (proposal_id, investor_id) do update
         set user_id = excluded.user_id,
             choice = excluded.choice,
             counter_proposal = excluded.counter_proposal,
             comment = excluded.comment,
             updated_at = now()`,
      [
        voteId,
        id,
        user.id,
        membership.investor_id,
        choice,
        choice === "nee" ? counter : "",
        choice === "ok" ? comment : "",
      ],
    );

    return NextResponse.json({
      ok: true,
      choice,
      investor_name: membership.investor_name,
      email: mail,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal vote failed", error);
    return NextResponse.json({ error: "Stemmen mislukt." }, { status: 500 });
  }
}
