import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import {
  sendBroadcastToMembers,
  sendTargetedMemberMail,
} from "@/lib/email";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

/** Admin-only: urgent message to all active members, or a targeted subset. */
export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();
    let body: { title?: string; body?: string; emails?: string[] };
    try {
      body = await readJsonLimited(request, 65_536);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const title = body.title?.trim() ?? "";
    const text = body.body?.trim() ?? "";
    if (!title || !text) {
      return NextResponse.json(
        { error: "Titel en tekst zijn verplicht." },
        { status: 400 },
      );
    }

    const emails = Array.isArray(body.emails)
      ? body.emails.map((e) => String(e).trim()).filter(Boolean)
      : [];

    const email =
      emails.length > 0
        ? await sendTargetedMemberMail({
            title,
            body: text,
            emails,
            actor: admin,
          })
        : await sendBroadcastToMembers({ title, body: text, actor: admin });

    if (!email.configured) {
      return NextResponse.json(
        { error: email.error || "E-mail is niet geconfigureerd." },
        { status: 503 },
      );
    }
    if (email.error && email.sent === 0) {
      return NextResponse.json(
        { error: email.error, email },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true, email });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Verzenden mislukt." }, { status: 500 });
  }
}
