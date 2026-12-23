import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sendOnlineMeetingEmails } from "@/lib/email";
import {
  parseExternalMeetingUrl,
  parseMeetingCallMode,
} from "@/lib/online-meeting";
import { scheduleMeetingAndRestart } from "@/lib/proposal-meeting";
import {
  getInvestorMembership,
  getProposal,
  getProposalMeetingSlot,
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
    const admin = await requireAdmin();
    const { id } = await context.params;

    let body: {
      slot_id?: string;
      call_mode?: string;
      external_url?: string;
      confirmed?: unknown;
    };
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

    const slotId = body.slot_id?.trim() ?? "";
    if (!slotId) {
      return NextResponse.json({ error: "Kies een van de 3 data." }, { status: 400 });
    }
    const callMode = parseMeetingCallMode(body.call_mode ?? "portal");
    if (!callMode) {
      return NextResponse.json(
        { error: "Kies het gesprek via het portaal, of een andere link." },
        { status: 400 },
      );
    }
    const externalUrl =
      callMode === "external" ? parseExternalMeetingUrl(body.external_url) : null;
    if (callMode === "external" && !externalUrl) {
      return NextResponse.json(
        { error: "Vul een https-link in voor het gesprek buiten het portaal." },
        { status: 400 },
      );
    }

    const slot = await getProposalMeetingSlot(slotId);
    const membership = await getInvestorMembership(admin.id);
    const scheduled = await scheduleMeetingAndRestart({
      proposalId: id,
      voteRound: proposal.vote_round,
      slotId,
      votingDays: proposal.voting_days,
      callMode,
      externalUrl,
      adminUserId: admin.id,
      adminInvestorId: membership?.investor_id ?? null,
      confirmed: body.confirmed === true,
    });
    if ("error" in scheduled) {
      return NextResponse.json({ error: scheduled.error }, { status: 400 });
    }

    const mail = await sendOnlineMeetingEmails({
      proposalId: id,
      title: proposal.title,
      startsAt: slot?.starts_at ?? scheduled.endsAt,
      callMode,
      actor: admin,
    });

    return NextResponse.json({
      ok: true,
      ends_at: scheduled.endsAt,
      email: {
        configured: mail.configured,
        sent: mail.sent,
        error: mail.error,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("meeting schedule failed", error);
    return NextResponse.json({ error: "Datum vastzetten mislukt." }, { status: 500 });
  }
}
