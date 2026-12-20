import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { processProposalJobs } from "@/lib/proposal-jobs";
import { getProposal } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

/**
 * Admin declares final outcome. Does not change or override individual votes —
 * only the final status label (aangenomen / afgewezen).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id } = await context.params;

    try {
      await processProposalJobs();
    } catch (error) {
      console.error("proposal jobs (outcome) failed", error);
    }

    let body: { outcome?: string };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    if (body.outcome !== "aangenomen" && body.outcome !== "afgewezen") {
      return NextResponse.json(
        { error: "Kies aangenomen of afgewezen." },
        { status: 400 },
      );
    }

    const proposal = await getProposal(id);
    if (!proposal) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }
    if (proposal.status === "open" && proposal.meeting_status === "collecting") {
      return NextResponse.json(
        { error: "De stemming is gepauzeerd voor groepsoverleg." },
        { status: 409 },
      );
    }

    // Close if still open (deadline passed or admin closes early with declaration).
    await sql(
      `update proposals
       set status = 'closed',
           outcome = $2,
           outcome_source = 'admin',
           outcome_set_by = $3,
           outcome_set_at = now()
       where id = $1`,
      [id, body.outcome, admin.id],
    );

    return NextResponse.json({
      ok: true,
      outcome: body.outcome,
      outcome_source: "admin",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal outcome failed", error);
    return NextResponse.json({ error: "Uitslag vastzetten mislukt." }, { status: 500 });
  }
}
