import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendProposalLiveEmails } from "@/lib/email";
import { newId } from "@/lib/ids";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import { getProposal, listProposalVotes } from "@/lib/queries";
import { BodyTooLargeError, clientIp, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

const CATEGORIES = new Set(["verbetering", "investering"]);

/**
 * Admin starts a new voting round from a Nee counter-proposal (optionally edited).
 * Parent proposal is closed as afgewezen; votes on the parent are left unchanged.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    const admin = await requireAdmin();
    const { id: parentId } = await context.params;

    let body: {
      source_vote_id?: string;
      title?: string;
      body?: string;
      category?: string;
      voting_days?: number;
    };
    try {
      body = await readJsonLimited(request, 65_536);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const title = body.title?.trim().slice(0, 200);
    const text = body.body?.trim().slice(0, 20_000);
    const category = body.category?.trim();
    const votingDays = Number(body.voting_days);
    const sourceVoteId = body.source_vote_id?.trim() || null;

    if (!title || !text) {
      return NextResponse.json(
        { error: "Titel en beschrijving zijn verplicht." },
        { status: 400 },
      );
    }
    if (!category || !CATEGORIES.has(category)) {
      return NextResponse.json(
        { error: "Kies verbetering of investering." },
        { status: 400 },
      );
    }
    if (!Number.isInteger(votingDays) || votingDays < 3 || votingDays > 30) {
      return NextResponse.json(
        { error: "Stemtermijn moet tussen 3 en 30 dagen liggen." },
        { status: 400 },
      );
    }

    const parent = await getProposal(parentId);
    if (!parent) {
      return NextResponse.json({ error: "Voorstel niet gevonden." }, { status: 404 });
    }

    if (sourceVoteId) {
      const votes = await listProposalVotes(parentId);
      const source = votes.find((v) => v.id === sourceVoteId);
      if (!source || source.choice !== "nee" || !source.counter_proposal.trim()) {
        return NextResponse.json(
          { error: "Ongeldig tegenvoorstel als bron." },
          { status: 400 },
        );
      }
    }

    const createLimit = await consumePersistentRateLimit(
      `proposal-spawn:${hashRateLimitPart(admin.id)}:${hashRateLimitPart(clientIp(request))}`,
      10,
      60 * 60 * 1000,
    );
    if (!createLimit.ok) {
      return NextResponse.json(
        {
          error: `Te veel acties. Probeer over ${createLimit.retryAfterSec}s opnieuw.`,
        },
        { status: 429 },
      );
    }

    const childId = newId();
    const startsAt = new Date();
    const endsAt = new Date(
      startsAt.getTime() + votingDays * 24 * 60 * 60 * 1000,
    );

    // Close parent without touching its votes; mark rejected in favour of new round.
    await sql(
      `update proposals
       set status = 'closed',
           outcome = 'afgewezen',
           outcome_source = 'admin',
           outcome_set_by = $2,
           outcome_set_at = now()
       where id = $1`,
      [parentId, admin.id],
    );

    await sql(
      `insert into proposals
        (id, author_id, title, body, category, voting_days, starts_at, ends_at,
         status, parent_proposal_id, source_vote_id)
       values (
         $1::text, $2::text, $3::text, $4::text, $5::text,
         $6::int, $7::timestamptz, $8::timestamptz, 'open',
         $9::text, $10::text
       )`,
      [
        childId,
        admin.id,
        title,
        text,
        category,
        votingDays,
        startsAt.toISOString(),
        endsAt.toISOString(),
        parentId,
        sourceVoteId,
      ],
    );

    const mailLimit = await consumePersistentRateLimit(
      `proposal-mail:${hashRateLimitPart(admin.id)}:${hashRateLimitPart(clientIp(request))}`,
      8,
      60 * 60 * 1000,
    );
    const email = mailLimit.ok
      ? await sendProposalLiveEmails({
          proposalId: childId,
          title,
          endsAt: endsAt.toISOString(),
          actor: admin,
        })
      : {
          configured: true,
          attempted: 0,
          sent: 0,
          failed: 0,
          error: `Nieuwe ronde geplaatst; e-mail overgeslagen (limiet, over ${mailLimit.retryAfterSec}s).`,
        };

    return NextResponse.json({ id: childId, email }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal spawn failed", error);
    return NextResponse.json(
      { error: "Nieuwe stemronde starten mislukt." },
      { status: 500 },
    );
  }
}
