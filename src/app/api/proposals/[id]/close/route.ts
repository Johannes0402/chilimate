import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  getProposal,
  listActiveInvestorUnits,
  listProposalVotes,
  proposalOutcomeFromTally,
  tallyProposalVotes,
} from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";

/**
 * Admin closes an open round early once every active investor unit has voted.
 * The outcome follows the tally. Individual votes are not changed.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;

    try {
      await processProposalJobs();
    } catch (error) {
      console.error("proposal jobs (close) failed", error);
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
    if (proposal.meeting_status === "collecting") {
      return NextResponse.json(
        { error: "De stemming is gepauzeerd voor groepsoverleg." },
        { status: 409 },
      );
    }

    const [votes, units] = await Promise.all([
      listProposalVotes(id),
      listActiveInvestorUnits(),
    ]);
    const voted = new Set(votes.map((vote) => vote.investor_id));
    const missing = units.filter((unit) => !voted.has(unit.id));
    if (units.length === 0 || missing.length > 0) {
      return NextResponse.json(
        {
          error:
            "Afronden kan pas als alle investeerder-units hebben gestemd.",
        },
        { status: 409 },
      );
    }

    const tally = tallyProposalVotes(votes, units.length);
    const outcome = proposalOutcomeFromTally(tally);
    const updated = await sql<{ id: string }>(
      `update proposals
       set status = 'closed',
           outcome = $2::text,
           outcome_source = 'auto',
           outcome_set_by = $3::text,
           outcome_set_at = now()
       where id = $1::text and status = 'open'
       returning id`,
      [id, outcome, admin.id],
    );
    if (updated.length === 0) {
      return NextResponse.json(
        { error: "Dit voorstel is al gesloten." },
        { status: 409 },
      );
    }

    return NextResponse.json({ ok: true, outcome, outcome_source: "auto" });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal close failed", error);
    return NextResponse.json({ error: "Afronden mislukt." }, { status: 500 });
  }
}
