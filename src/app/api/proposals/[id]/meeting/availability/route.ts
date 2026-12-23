import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import {
  saveAdminMeetingAvailability,
  saveMeetingAvailability,
} from "@/lib/proposal-meeting";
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

    let body: { slot_ids?: unknown; none_available?: unknown };
    try {
      body = await readJsonLimited(request, 8_192);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const membership = await getInvestorMembership(user.id);
    if (!membership && user.role !== "admin") {
      return NextResponse.json(
        { error: "Je account is niet gekoppeld aan een investeerder-unit." },
        { status: 403 },
      );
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

    const slotIds = Array.isArray(body.slot_ids)
      ? body.slot_ids.filter((value): value is string => typeof value === "string")
      : [];
    const saved = membership
      ? await saveMeetingAvailability({
          proposalId: id,
          voteRound: proposal.vote_round,
          investorId: membership.investor_id,
          userId: user.id,
          slotIds,
          noneAvailable: body.none_available === true,
        })
      : await saveAdminMeetingAvailability({
          proposalId: id,
          voteRound: proposal.vote_round,
          userId: user.id,
          slotIds,
          noneAvailable: body.none_available === true,
        });
    if ("error" in saved) {
      return NextResponse.json({ error: saved.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("meeting availability failed", error);
    return NextResponse.json({ error: "Beschikbaarheid opslaan mislukt." }, { status: 500 });
  }
}
