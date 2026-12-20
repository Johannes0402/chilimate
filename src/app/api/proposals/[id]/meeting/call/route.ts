import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import {
  parseExternalMeetingUrl,
  parseMeetingCallMode,
} from "@/lib/online-meeting";
import { getOnlineMeeting } from "@/lib/queries";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";
import { ensureSeeded } from "@/lib/seed";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded();
    await requireAdmin();
    const { id } = await context.params;

    let body: { call_mode?: string; external_url?: string };
    try {
      body = await readJsonLimited(request, 4_096);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const meeting = await getOnlineMeeting(id);
    if (!meeting) {
      return NextResponse.json(
        { error: "Er is nog geen overlegdatum vastgezet." },
        { status: 404 },
      );
    }

    const callMode = parseMeetingCallMode(body.call_mode);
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

    await sql(
      `update proposals
       set meeting_call_mode = $2::text,
           meeting_external_url = $3::text
       where id = $1::text and meeting_chosen_at is not null`,
      [id, callMode, externalUrl],
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("meeting call update failed", error);
    return NextResponse.json({ error: "Gesprek bijwerken mislukt." }, { status: 500 });
  }
}
