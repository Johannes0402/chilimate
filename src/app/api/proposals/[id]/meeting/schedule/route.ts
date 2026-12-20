import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { scheduleMeetingAndRestart } from "@/lib/proposal-meeting";
import {
  getInvestorMembership,
  getProposal,
  proposalMeetingOpen,
} from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const user = await requireUser();
    const { id } = await context.params;

    let body: { slot_id?: string };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }
    if (!proposalMeetingOpen(proposal)) {
      return NextResponse.json(
        { error: "Er staat nu geen groepsoverleg open." },
        { status: 409 },
      );
    }

    const membership = await getInvestorMembership(user.id);
    const isRequester = membership?.investor_id === proposal.meeting_requested_by;
    if (user.role !== "admin" && !isRequester) {
      return NextResponse.json(
        { error: "Alleen de aanvrager of een admin kan de datum vastzetten." },
        { status: 403 },
      );
    }

    const slotId = body.slot_id?.trim() ?? "";
    if (!slotId) {
      return NextResponse.json({ error: "Kies een van de 3 data." }, { status: 400 });
    }
    const scheduled = await scheduleMeetingAndRestart({
      proposalId: id,
      voteRound: proposal.vote_round,
      slotId,
      votingDays: proposal.voting_days,
    });
    if ("error" in scheduled) {
      return NextResponse.json({ error: scheduled.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true, ends_at: scheduled.endsAt });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("meeting schedule failed", error);
    return NextResponse.json({ error: "Datum vastzetten mislukt." }, { status: 500 });
  }
}
