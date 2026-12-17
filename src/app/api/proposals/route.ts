import { NextResponse } from "next/server";
import { AuthError, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendProposalLiveEmails } from "@/lib/email";
import { newId } from "@/lib/ids";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import { listProposals } from "@/lib/queries";
import { BodyTooLargeError, clientIp, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

const CATEGORIES = new Set(["verbetering", "investering"]);

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json(await listProposals(user.id));
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Laden mislukt." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const user = await requireUser();

    let body: {
      title?: string;
      body?: string;
      category?: string;
      voting_days?: number;
      acknowledge_silent?: boolean;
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
    if (!body.acknowledge_silent) {
      return NextResponse.json(
        {
          error:
            "Bevestig dat niet-stemmers stilzwijgend als akkoord tellen.",
        },
        { status: 400 },
      );
    }

    const createLimit = await consumePersistentRateLimit(
      `proposal-create:${hashRateLimitPart(user.id)}:${hashRateLimitPart(clientIp(request))}`,
      10,
      60 * 60 * 1000,
    );
    if (!createLimit.ok) {
      return NextResponse.json(
        {
          error: `Te veel voorstellen. Probeer over ${createLimit.retryAfterSec}s opnieuw.`,
        },
        { status: 429 },
      );
    }

    const id = newId();
    const startsAt = new Date();
    const endsAt = new Date(
      startsAt.getTime() + votingDays * 24 * 60 * 60 * 1000,
    );

    try {
      // Explicit casts: pooled Postgres can error with
      // "inconsistent types deduced for parameter $N" on untyped params.
      await sql(
        `insert into proposals
          (id, author_id, title, body, category, voting_days, starts_at, ends_at, status)
         values (
           $1::text, $2::text, $3::text, $4::text, $5::text,
           $6::int, $7::timestamptz, $8::timestamptz, 'open'
         )`,
        [
          id,
          user.id,
          title,
          text,
          category,
          votingDays,
          startsAt.toISOString(),
          endsAt.toISOString(),
        ],
      );
    } catch (error) {
      console.error("proposal insert failed", error);
      const detail =
        error instanceof Error ? error.message.slice(0, 180) : "onbekende fout";
      return NextResponse.json(
        { error: `Opslaan mislukt (${detail}).` },
        { status: 500 },
      );
    }

    // Mail must never fail the create — Resend/timeouts used to surface as
    // "Opslaan mislukt" even when the row was (or should have been) saved.
    let email: {
      configured: boolean;
      attempted: number;
      sent: number;
      failed: number;
      error?: string;
    };
    try {
      const mailLimit = await consumePersistentRateLimit(
        `proposal-mail:${hashRateLimitPart(user.id)}:${hashRateLimitPart(clientIp(request))}`,
        8,
        60 * 60 * 1000,
      );
      email = mailLimit.ok
        ? await sendProposalLiveEmails({
            proposalId: id,
            title,
            endsAt: endsAt.toISOString(),
            actor: user,
          })
        : {
            configured: true,
            attempted: 0,
            sent: 0,
            failed: 0,
            error: `Voorstel opgeslagen; e-mail overgeslagen (limiet, over ${mailLimit.retryAfterSec}s).`,
          };
    } catch (error) {
      console.error("proposal mail failed after insert", error);
      email = {
        configured: true,
        attempted: 0,
        sent: 0,
        failed: 0,
        error:
          error instanceof Error
            ? `Voorstel opgeslagen; e-mail mislukt: ${error.message.slice(0, 120)}`
            : "Voorstel opgeslagen; e-mail mislukt.",
      };
    }

    return NextResponse.json({ id, email }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("proposal create failed", error);
    const detail =
      error instanceof Error ? error.message.slice(0, 180) : "onbekende fout";
    return NextResponse.json(
      { error: `Opslaan mislukt (${detail}).` },
      { status: 500 },
    );
  }
}
