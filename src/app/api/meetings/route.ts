import { NextResponse } from "next/server";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { sendMeetingReportEmails } from "@/lib/email";
import { newId } from "@/lib/ids";
import {
  consumePersistentRateLimit,
  hashRateLimitPart,
} from "@/lib/persistent-rate-limit";
import { listMeetings } from "@/lib/queries";
import { BodyTooLargeError, clientIp, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function GET() {
  try {
    await requireUser();
    return NextResponse.json(await listMeetings());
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
    const admin = await requireAdmin();
    let body: {
      meeting_date?: string;
      title?: string;
      attendees?: string;
      body?: string;
      actions?: Array<{ title: string; owner?: string; due_date?: string }>;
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
    const meetingDate = body.meeting_date?.trim().slice(0, 32);
    if (!title || !meetingDate) {
      return NextResponse.json({ error: "Datum en titel zijn verplicht." }, { status: 400 });
    }
    const meetingId = newId();
    await sql(
      `insert into meetings (id, meeting_date, title, attendees, body, created_by)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        meetingId,
        meetingDate,
        title,
        (body.attendees?.trim() ?? "").slice(0, 1000),
        (body.body?.trim() ?? "").slice(0, 20_000),
        admin.id,
      ],
    );
    const actions = (body.actions ?? []).slice(0, 50);
    const actionTitles: string[] = [];
    for (const action of actions) {
      if (!action.title?.trim()) continue;
      const titleText = action.title.trim().slice(0, 300);
      actionTitles.push(titleText);
      await sql(
        `insert into action_items (id, meeting_id, title, owner, due_date)
         values ($1,$2,$3,$4,$5)`,
        [
          newId(),
          meetingId,
          titleText,
          (action.owner?.trim() ?? "").slice(0, 120),
          action.due_date?.slice(0, 32) || null,
        ],
      );
    }

    const mailLimit = await consumePersistentRateLimit(
      `meeting-mail:${hashRateLimitPart(admin.id)}:${hashRateLimitPart(clientIp(request))}`,
      8,
      60 * 60 * 1000,
    );
    const email = mailLimit.ok
      ? await sendMeetingReportEmails({
          meetingId,
          title,
          meetingDate,
          attendees: (body.attendees?.trim() ?? "").slice(0, 1000),
          body: (body.body?.trim() ?? "").slice(0, 20_000),
          actionTitles,
          actor: admin,
        })
      : {
          configured: true,
          attempted: 0,
          sent: 0,
          failed: 0,
          error: `Vergadering opgeslagen; e-mail overgeslagen (limiet, over ${mailLimit.retryAfterSec}s).`,
        };

    return NextResponse.json({ id: meetingId, email }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}
