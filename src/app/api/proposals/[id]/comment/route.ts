import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { processProposalJobs } from "@/lib/proposal-jobs";
import { getInvestorMembership, getProposal } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

async function processJobsSafe() {
  try {
    await processProposalJobs();
  } catch (error) {
    console.error("proposal jobs (comment) failed", error);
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

    let body: { comment?: string };
    try {
      body = await readJsonLimited(request, 32_768);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const comment = (body.comment ?? "").trim().slice(0, 5_000);
    if (!comment) {
      return NextResponse.json(
        { error: "Schrijf eerst een opmerking." },
        { status: 400 },
      );
    }

    const membership = await getInvestorMembership(user.id);
    if (!membership) {
      return NextResponse.json(
        {
          error:
            "Je account is niet gekoppeld aan een investeerder-unit. Vraag een admin om je te koppelen.",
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
    if (
      proposal.meeting_status !== "collecting" &&
      new Date(proposal.ends_at).getTime() <= Date.now()
    ) {
      await processJobsSafe();
      return NextResponse.json(
        { error: "De stemtermijn is verlopen." },
        { status: 409 },
      );
    }

    const votes = await sql<{ id: string }>(
      `select id from proposal_votes
       where proposal_id = $1::text and investor_id = $2::text
       limit 1`,
      [id, membership.investor_id],
    );
    if (!votes[0]) {
      return NextResponse.json(
        {
          error:
            "Jullie unit heeft nog niet gestemd. Breng eerst de unitstem uit.",
        },
        { status: 409 },
      );
    }

    const commentId = newId();
    await sql(
      `insert into proposal_vote_comments
        (id, proposal_id, investor_id, user_id, body, created_at)
       values ($1::text, $2::text, $3::text, $4::text, $5::text, now())`,
      [commentId, id, membership.investor_id, user.id, comment],
    );

    return NextResponse.json({ ok: true, id: commentId }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal comment failed", error);
    return NextResponse.json(
      { error: "Opmerking opslaan mislukt." },
      { status: 500 },
    );
  }
}
