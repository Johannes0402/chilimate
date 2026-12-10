import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth";
import { sendTestEmail } from "@/lib/email";
import { BodyTooLargeError, readJsonLimited } from "@/lib/request-meta";

/** Admin-only: send one Resend test message to verify DNS + API key. */
export async function POST(request: Request) {
  try {
    await requireAdmin();
    let body: { to?: string };
    try {
      body = await readJsonLimited(request, 2_048);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        return NextResponse.json({ error: "Verzoek te groot." }, { status: 413 });
      }
      return NextResponse.json({ error: "Ongeldige invoer." }, { status: 400 });
    }

    const to = body.to?.trim() ?? "";
    const result = await sendTestEmail(to);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    const message =
      error instanceof Error ? error.message : "Verzenden mislukt.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
