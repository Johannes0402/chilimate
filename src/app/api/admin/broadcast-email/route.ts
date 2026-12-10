import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sendBroadcastToMembers } from "@/lib/email";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

/** Admin-only: urgent message to all active members. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
    let body: { title?: string; body?: string };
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

    const email = await sendBroadcastToMembers({ title, body: text });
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
