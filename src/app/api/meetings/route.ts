import { NextResponse } from "next/server";
import { AuthError, requireAdmin, requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { newId } from "@/lib/ids";
import { listMeetings } from "@/lib/queries";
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
    const body = (await request.json()) as {
      meeting_date?: string;
      title?: string;
      attendees?: string;
      body?: string;
      actions?: Array<{ title: string; owner?: string; due_date?: string }>;
    };
    const title = body.title?.trim();
    if (!title || !body.meeting_date) {
      return NextResponse.json({ error: "Datum en titel zijn verplicht." }, { status: 400 });
    }
    const meetingId = newId();
    await sql(
      `insert into meetings (id, meeting_date, title, attendees, body, created_by)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        meetingId,
        body.meeting_date,
        title,
        body.attendees?.trim() ?? "",
        body.body?.trim() ?? "",
        admin.id,
      ],
    );
    for (const action of body.actions ?? []) {
      if (!action.title?.trim()) continue;
      await sql(
        `insert into action_items (id, meeting_id, title, owner, due_date)
         values ($1,$2,$3,$4,$5)`,
        [
          newId(),
          meetingId,
          action.title.trim(),
          action.owner?.trim() ?? "",
          action.due_date || null,
        ],
      );
    }
    return NextResponse.json({ id: meetingId }, { status: 201 });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Opslaan mislukt." }, { status: 500 });
  }
}
