import { sql } from "@/lib/db";
import { readyDb } from "@/lib/queries";

export type MailRecipient = { email: string; name: string };

export type MeetingMailInput = {
  meetingId: string;
  title: string;
  meetingDate: string;
  attendees: string;
  body: string;
  actionTitles: string[];
};

export type MeetingMailResult = {
  configured: boolean;
  attempted: number;
  sent: number;
  failed: number;
  error?: string;
};

function normalizeSecret(raw: string) {
  return raw
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}

function appOrigin() {
  const fromEnv = normalizeSecret(process.env.APP_ORIGIN ?? "");
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  return "https://www.chilimate.com";
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMeetingDate(value: string) {
  const d = new Date(value.includes("T") ? value : `${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("nl-NL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function emailConfigured() {
  return Boolean(
    normalizeSecret(process.env.RESEND_API_KEY ?? "") &&
      normalizeSecret(process.env.EMAIL_FROM ?? ""),
  );
}

export async function listActiveMailRecipients() {
  await readyDb();
  return sql<MailRecipient>(
    `select email, name from users
     where active = true and coalesce(trim(email), '') <> ''
     order by name`,
  );
}

function buildMeetingEmail(input: MeetingMailInput) {
  const link = `${appOrigin()}/vergaderingen/${input.meetingId}`;
  const dateLabel = formatMeetingDate(input.meetingDate);
  const attendees = input.attendees.trim() || "niet genoteerd";
  const bodyHtml = escapeHtml(input.body.trim() || "(geen tekst)").replace(
    /\n/g,
    "<br />",
  );
  const actions =
    input.actionTitles.length > 0
      ? `<p><strong>Actiepunten</strong></p><ul>${input.actionTitles
          .map((t) => `<li>${escapeHtml(t)}</li>`)
          .join("")}</ul>`
      : "";

  const subject = `Vergaderverslag: ${input.title} (${dateLabel})`;
  const html = `
    <div style="font-family: Georgia, 'Times New Roman', serif; line-height: 1.5; color: #1a1a1a;">
      <p style="margin: 0 0 8px; font-size: 13px; color: #555;">Chilamate · vergaderverslag</p>
      <h1 style="margin: 0 0 4px; font-size: 22px;">${escapeHtml(input.title)}</h1>
      <p style="margin: 0 0 16px; color: #555;">${escapeHtml(dateLabel)} · Aanwezig: ${escapeHtml(attendees)}</p>
      <div style="margin: 0 0 20px;">${bodyHtml}</div>
      ${actions}
      <p style="margin: 24px 0 0;">
        <a href="${escapeHtml(link)}" style="color: #1f5c3a;">Open het verslag op chilimate.com</a>
      </p>
    </div>
  `.trim();

  const text = [
    `Chilamate — vergaderverslag`,
    input.title,
    `${dateLabel} · Aanwezig: ${attendees}`,
    "",
    input.body.trim() || "(geen tekst)",
    "",
    ...(input.actionTitles.length
      ? ["Actiepunten:", ...input.actionTitles.map((t) => `- ${t}`), ""]
      : []),
    `Open: ${link}`,
  ].join("\n");

  return { subject, html, text };
}

/** One-off test email (admin). Throws only on config/API failure. */
export async function sendTestEmail(to: string) {
  const apiKey = normalizeSecret(process.env.RESEND_API_KEY ?? "");
  const from = normalizeSecret(process.env.EMAIL_FROM ?? "");
  if (!apiKey || !from) {
    throw new Error("E-mail is niet geconfigureerd (RESEND_API_KEY / EMAIL_FROM).");
  }
  const recipient = to.trim().toLowerCase();
  if (!recipient || recipient.length > 254 || !recipient.includes("@")) {
    throw new Error("Ongeldig e-mailadres.");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: "Chilamate — testmail",
      html: `
        <div style="font-family: Georgia, 'Times New Roman', serif; line-height: 1.5; color: #1a1a1a;">
          <p style="margin: 0 0 8px; font-size: 13px; color: #555;">Chilamate · e-mailtest</p>
          <h1 style="margin: 0 0 12px; font-size: 22px;">Resend werkt</h1>
          <p style="margin: 0 0 12px;">
            Dit is een test vanaf <strong>${escapeHtml(from)}</strong>.
            Vergaderverslagen kunnen nu naar actieve leden worden gemaild.
          </p>
          <p style="margin: 0;">
            <a href="${escapeHtml(appOrigin())}" style="color: #1f5c3a;">Open chilimate.com</a>
          </p>
        </div>
      `.trim(),
      text: [
        "Chilamate — e-mailtest",
        "",
        `Dit is een test vanaf ${from}.`,
        "Vergaderverslagen kunnen nu naar actieve leden worden gemaild.",
        "",
        appOrigin(),
      ].join("\n"),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `Resend ${res.status}${detail ? `: ${detail.slice(0, 300)}` : ""}`,
    );
  }

  const data = (await res.json().catch(() => null)) as { id?: string } | null;
  return { id: data?.id ?? null, to: recipient, from };
}

/** Send meeting report copy to each active user. Fail-soft: never throws. */
export async function sendMeetingReportEmails(
  input: MeetingMailInput,
): Promise<MeetingMailResult> {
  const apiKey = normalizeSecret(process.env.RESEND_API_KEY ?? "");
  const from = normalizeSecret(process.env.EMAIL_FROM ?? "");
  if (!apiKey || !from) {
    return {
      configured: false,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "E-mail is niet geconfigureerd (RESEND_API_KEY / EMAIL_FROM).",
    };
  }

  let recipients: MailRecipient[];
  try {
    recipients = await listActiveMailRecipients();
  } catch (error) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: error instanceof Error ? error.message : "Ontvangers laden mislukt.",
    };
  }

  if (recipients.length === 0) {
    return { configured: true, attempted: 0, sent: 0, failed: 0 };
  }

  const { subject, html, text } = buildMeetingEmail(input);
  const payloads = recipients.map((r) => ({
    from,
    to: [r.email],
    subject,
    html,
    text,
  }));

  // Resend batch: max 100 per request
  const chunks: (typeof payloads)[] = [];
  for (let i = 0; i < payloads.length; i += 100) {
    chunks.push(payloads.slice(i, i + 100));
  }

  let sent = 0;
  let failed = 0;
  let lastError: string | undefined;

  for (const chunk of chunks) {
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        failed += chunk.length;
        lastError = `Resend ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`;
        continue;
      }
      sent += chunk.length;
    } catch (error) {
      failed += chunk.length;
      lastError =
        error instanceof Error ? error.message : "Netwerkfout bij verzenden.";
    }
  }

  return {
    configured: true,
    attempted: recipients.length,
    sent,
    failed,
    error: failed > 0 ? lastError : undefined,
  };
}
