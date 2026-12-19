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
import { RECEIPT_MAX_BYTES } from "@/lib/receipts";
import {
  BodyTooLargeError,
  clientIp,
  contentLengthTooLarge,
  readJsonLimited,
  requestWithLimitedBody,
} from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";
import { parseVaultFile } from "@/lib/vault";

const CATEGORIES = new Set(["verbetering", "investering"]);
const MAX_ATTACHMENT_BODY = RECEIPT_MAX_BYTES + 256 * 1024;
const ATTACHMENT_LIMIT =
  "Een PDF mag maximaal 4 MB zijn. Een foto moet na verkleinen binnen 4 MB vallen.";

type ProposalInput = {
  title?: string;
  body?: string;
  category?: string;
  voting_days?: number;
  acknowledge_silent?: boolean;
  attachment?: File | null;
};

function truthyFlag(value: unknown) {
  if (value === true) return true;
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

async function readProposalInput(request: Request): Promise<ProposalInput> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("multipart/form-data")) {
    if (contentLengthTooLarge(request, MAX_ATTACHMENT_BODY)) {
      throw new BodyTooLargeError();
    }
    const limited = await requestWithLimitedBody(request, MAX_ATTACHMENT_BODY);
    const form = await limited.formData();
    const file = form.get("attachment");
    return {
      title: String(form.get("title") ?? ""),
      body: String(form.get("body") ?? ""),
      category: String(form.get("category") ?? ""),
      voting_days: Number(form.get("voting_days")),
      acknowledge_silent: truthyFlag(form.get("acknowledge_silent")),
      attachment: file instanceof File && file.size > 0 ? file : null,
    };
  }

  const body = await readJsonLimited<ProposalInput>(request, 65_536);
  return {
    ...body,
    acknowledge_silent: truthyFlag(body.acknowledge_silent),
    attachment: null,
  };
}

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

    let input: ProposalInput;
    try {
      input = await readProposalInput(request);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: ATTACHMENT_LIMIT }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const title = input.title?.trim().slice(0, 200);
    const text = input.body?.trim().slice(0, 20_000);
    const category = input.category?.trim();
    const votingDays = Number(input.voting_days);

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
    if (!input.acknowledge_silent) {
      return NextResponse.json(
        {
          error:
            "Bevestig dat niet-stemmers stilzwijgend als akkoord tellen.",
        },
        { status: 400 },
      );
    }

    let attachment: {
      filename: string;
      mime: string;
      buffer: Buffer;
      size: number;
    } | null = null;
    if (input.attachment) {
      const parsed = await parseVaultFile(input.attachment);
      if ("error" in parsed) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      attachment = parsed;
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
      if (attachment) {
        await sql(
          `insert into proposal_attachments
            (id, proposal_id, filename, mime_type, data, size_bytes, uploaded_by)
           values ($1::text, $2::text, $3::text, $4::text, $5::bytea, $6::int, $7::text)`,
          [
            newId(),
            id,
            attachment.filename,
            attachment.mime,
            attachment.buffer,
            attachment.size,
            user.id,
          ],
        );
      }
    } catch (error) {
      await sql(`delete from proposals where id = $1::text`, [id]).catch(() => []);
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
