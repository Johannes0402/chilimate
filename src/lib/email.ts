import { sql } from "@/lib/db";
import { formatAmsterdamDeadline } from "@/lib/format";
import { newId } from "@/lib/ids";
import { readyDb } from "@/lib/queries";
import type { OutboundEmailKind, SessionUser } from "@/lib/types";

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
  logId?: string;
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

function mailCredentials() {
  const apiKey = normalizeSecret(process.env.RESEND_API_KEY ?? "");
  const from = normalizeSecret(process.env.EMAIL_FROM ?? "");
  const replyTo =
    normalizeSecret(process.env.EMAIL_REPLY_TO ?? "") ||
    "johannes0402@proton.me";
  return { apiKey, from, replyTo };
}

export function emailConfigured() {
  const { apiKey, from } = mailCredentials();
  return Boolean(apiKey && from);
}

export async function listActiveMailRecipients() {
  await readyDb();
  return sql<MailRecipient>(
    `select email, name from users
     where active = true and coalesce(trim(email), '') <> ''
     order by name`,
  );
}

type BatchPayload = {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  html: string;
  text: string;
};

async function sendResendBatch(
  apiKey: string,
  payloads: BatchPayload[],
): Promise<Pick<MeetingMailResult, "sent" | "failed" | "error">> {
  const chunks: BatchPayload[][] = [];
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

  return { sent, failed, error: failed > 0 ? lastError : undefined };
}

async function logOutboundEmail(input: {
  kind: OutboundEmailKind;
  subject: string;
  body: string;
  recipients: MailRecipient[];
  result: Pick<MeetingMailResult, "sent" | "failed" | "error">;
  actor?: SessionUser | null;
}) {
  const id = newId();
  try {
    await readyDb();
    await sql(
      `insert into outbound_emails
        (id, kind, subject, body, sent_by, sent_by_name, recipient_count,
         recipients, sent_count, failed_count, error)
       values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11)`,
      [
        id,
        input.kind,
        input.subject.slice(0, 200),
        input.body.slice(0, 20_000),
        input.actor?.id ?? null,
        input.actor?.name ?? "",
        input.recipients.length,
        JSON.stringify(input.recipients),
        input.result.sent,
        input.result.failed,
        input.result.error ?? "",
      ],
    );
    return id;
  } catch (error) {
    console.error("outbound_emails log failed", error);
    return undefined;
  }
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
      <p style="margin: 24px 0 8px; color: #555; font-size: 13px;">
        Antwoorden kan naar
        <a href="mailto:johannes0402@proton.me" style="color: #1f5c3a;">johannes0402@proton.me</a>.
      </p>
      <p style="margin: 0;">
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
    "Antwoorden: johannes0402@proton.me",
    `Open: ${link}`,
  ].join("\n");

  return { subject, html, text, bodyForLog: input.body.trim() };
}

function buildBroadcastEmail(title: string, body: string) {
  const subject = title.trim().slice(0, 200);
  const bodyText = body.trim().slice(0, 20_000);
  const bodyHtml = escapeHtml(bodyText || "(geen tekst)").replace(/\n/g, "<br />");
  const html = `
    <div style="font-family: Georgia, 'Times New Roman', serif; line-height: 1.5; color: #1a1a1a;">
      <p style="margin: 0 0 8px; font-size: 13px; color: #555;">Chilamate · bericht aan alle leden</p>
      <h1 style="margin: 0 0 16px; font-size: 22px;">${escapeHtml(subject)}</h1>
      <div style="margin: 0 0 20px;">${bodyHtml}</div>
      <p style="margin: 24px 0 8px; color: #555; font-size: 13px;">
        Antwoorden kan naar
        <a href="mailto:johannes0402@proton.me" style="color: #1f5c3a;">johannes0402@proton.me</a>
        (noreply@mail.chilimate.com is alleen verzenden).
      </p>
      <p style="margin: 0;">
        <a href="${escapeHtml(appOrigin())}" style="color: #1f5c3a;">Open chilimate.com</a>
      </p>
    </div>
  `.trim();
  const text = [
    "Chilamate — bericht aan alle leden",
    subject,
    "",
    bodyText || "(geen tekst)",
    "",
    "Antwoorden: johannes0402@proton.me",
    "(noreply@mail.chilimate.com is alleen verzenden)",
    appOrigin(),
  ].join("\n");
  return { subject, html, text, bodyForLog: bodyText };
}

async function sendPreparedMail(input: {
  kind: OutboundEmailKind;
  subject: string;
  html: string;
  text: string;
  bodyForLog: string;
  recipients: MailRecipient[];
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
  const { apiKey, from, replyTo } = mailCredentials();
  if (!apiKey || !from) {
    return {
      configured: false,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "E-mail is niet geconfigureerd (RESEND_API_KEY / EMAIL_FROM).",
    };
  }
  if (input.recipients.length === 0) {
    return { configured: true, attempted: 0, sent: 0, failed: 0 };
  }

  const payloads = input.recipients.map((r) => ({
    from,
    to: [r.email],
    reply_to: replyTo,
    subject: input.subject,
    html: input.html,
    text: input.text,
  }));

  const batch = await sendResendBatch(apiKey, payloads);
  const logId = await logOutboundEmail({
    kind: input.kind,
    subject: input.subject,
    body: input.bodyForLog,
    recipients: input.recipients,
    result: batch,
    actor: input.actor,
  });

  return {
    configured: true,
    attempted: input.recipients.length,
    ...batch,
    logId,
  };
}

/** Admin broadcast to every active member. Fail-soft result shape. */
export async function sendBroadcastToMembers(input: {
  title: string;
  body: string;
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
  const title = input.title.trim().slice(0, 200);
  const body = input.body.trim().slice(0, 20_000);
  if (!title || !body) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "Titel en tekst zijn verplicht.",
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

  const prepared = buildBroadcastEmail(title, body);
  return sendPreparedMail({
    kind: "broadcast",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

/** Send the same style broadcast to a specific set of addresses. */
export async function sendTargetedMemberMail(input: {
  title: string;
  body: string;
  emails: string[];
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
  const title = input.title.trim().slice(0, 200);
  const body = input.body.trim().slice(0, 20_000);
  if (!title || !body) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "Titel en tekst zijn verplicht.",
    };
  }

  const wanted = [
    ...new Set(
      input.emails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes("@") && e.length <= 254),
    ),
  ];
  if (wanted.length === 0) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "Geen geldig e-mailadres.",
    };
  }

  let recipients: MailRecipient[];
  try {
    await readyDb();
    recipients = await sql<MailRecipient>(
      `select email, name from users
       where active = true and lower(email) = any($1::text[])
       order by name`,
      [wanted],
    );
  } catch (error) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: error instanceof Error ? error.message : "Ontvangers laden mislukt.",
    };
  }

  // Only active portal users — never an open relay to arbitrary addresses.
  if (recipients.length === 0) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error:
        "Geen actieve gebruiker met dit e-mailadres. Voeg eerst een account toe.",
    };
  }

  const prepared = buildBroadcastEmail(title, body);
  return sendPreparedMail({
    kind: "targeted",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

/** Send meeting report copy to each active user. Fail-soft: never throws. */
export async function sendMeetingReportEmails(
  input: MeetingMailInput & { actor?: SessionUser | null },
): Promise<MeetingMailResult> {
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

  const prepared = buildMeetingEmail(input);
  return sendPreparedMail({
    kind: "meeting",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

function formatEndsAt(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const stamp = new Intl.DateTimeFormat("nl-NL", {
    timeZone: "Europe/Amsterdam",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  return `${stamp} (Amsterdamse tijd)`;
}

function buildProposalLiveEmail(input: {
  proposalId: string;
  title: string;
  endsAt: string;
}) {
  const link = `${appOrigin()}/voorstellen/${input.proposalId}`;
  const title = input.title.trim().slice(0, 200);
  const endsLabel = formatEndsAt(input.endsAt);
  const subject = `Nieuw voorstel: ${title}`;
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Er staat een nieuw voorstel klaar om op te stemmen in Chilamate.</p>
      <p><strong>${escapeHtml(title)}</strong></p>
      <p>Stemtermijn tot ${escapeHtml(endsLabel)}.</p>
      <p><a href="${escapeHtml(link)}">Open het voorstel in het portaal</a></p>
      <p style="color:#666;font-size:13px">Eén stem per investeerder-unit. Wie niet stemt, telt stilzwijgend als akkoord. Groepsoverleg is geen Ja en geen Nee: de stemming pauzeert tot er een datum voor de Portal Call is gekozen.</p>
    </div>
  `;
  const text = [
    "Er staat een nieuw voorstel klaar om op te stemmen in Chilamate.",
    "",
    title,
    `Stemtermijn tot ${endsLabel}.`,
    "",
    link,
    "",
    "Eén stem per investeerder-unit. Wie niet stemt, telt stilzwijgend als akkoord. Groepsoverleg is geen Ja en geen Nee: de stemming pauzeert tot er een datum voor de Portal Call is gekozen.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

function buildProposalReminderEmail(input: {
  proposalId: string;
  title: string;
  endsAt: string;
}) {
  const link = `${appOrigin()}/voorstellen/${input.proposalId}`;
  const title = input.title.trim().slice(0, 200);
  const endsLabel = formatEndsAt(input.endsAt);
  const subject = `Herinnering: stem op “${title}”`;
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Je hebt nog niet gestemd op dit voorstel. Halverwege de stemtermijn sturen we deze herinnering.</p>
      <p><strong>${escapeHtml(title)}</strong></p>
      <p>Stemtermijn tot ${escapeHtml(endsLabel)}.</p>
      <p><a href="${escapeHtml(link)}">Stem nu in het portaal</a></p>
      <p style="color:#666;font-size:13px">Eén stem per investeerder-unit. Wie niet stemt, telt stilzwijgend als akkoord. Deze herinnering geldt alleen tijdens een lopende Ja/Nee-ronde.</p>
    </div>
  `;
  const text = [
    "Je hebt nog niet gestemd op dit voorstel.",
    "",
    title,
    `Stemtermijn tot ${endsLabel}.`,
    "",
    link,
    "",
    "Eén stem per investeerder-unit. Wie niet stemt, telt stilzwijgend als akkoord. Deze herinnering geldt alleen tijdens een lopende Ja/Nee-ronde.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

function buildOnlineMeetingEmail(input: {
  proposalId: string;
  title: string;
  startsAt: string;
  callMode: "portal" | "external";
}) {
  const link = `${appOrigin()}/online-overleg/${input.proposalId}`;
  const title = input.title.trim().slice(0, 200);
  const when = formatEndsAt(input.startsAt);
  const how =
    input.callMode === "external"
      ? "Het gesprek loopt via een andere link. Die staat na inloggen op de overlegpagina."
      : "Log in, open het tabblad Online overleg en start daar het gesprek.";
  const subject = `Online overleg: ${title}`;
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Er is een online overleg vastgelegd in Chilamate.</p>
      <p><strong>${escapeHtml(title)}</strong></p>
      <p>${escapeHtml(when)}.</p>
      <p>${escapeHtml(how)}</p>
      <p><a href="${escapeHtml(link)}">Log in en open het overleg</a></p>
      <p style="color:#666;font-size:13px">De link werkt alleen na inloggen met je eigen portaalaccount.</p>
    </div>
  `;
  const text = [
    "Er is een online overleg vastgelegd in Chilamate.",
    "",
    title,
    when,
    how,
    "",
    link,
    "",
    "De link werkt alleen na inloggen met je eigen portaalaccount.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

/** Tell every active member that an online meeting time is set. */
export async function sendOnlineMeetingEmails(input: {
  proposalId: string;
  title: string;
  startsAt: string;
  callMode: "portal" | "external";
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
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
  const prepared = buildOnlineMeetingEmail(input);
  return sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

function buildPortalCallAvailabilityEmail(input: {
  proposalId: string;
  title: string;
  slots: string[];
}) {
  const link = `${appOrigin()}/voorstellen/${input.proposalId}`;
  const title = input.title.trim().slice(0, 200);
  const slotLines = input.slots.map(
    (slot, index) => `${index + 1}. ${formatAmsterdamDeadline(slot)}`,
  );
  const subject = `Portal Call: geef je beschikbaarheid door — ${title}`;
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Er is groepsoverleg aangevraagd via een Portal Call. De Ja/Nee-stemming is gepauzeerd.</p>
      <p><strong>${escapeHtml(title)}</strong></p>
      <p>Geef in het portaal aan op welke van deze momenten jullie unit kan:</p>
      <ul>
        ${slotLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
      </ul>
      <p><a href="${escapeHtml(link)}">Open het voorstel en kies de data</a></p>
      <p style="color:#666;font-size:13px">De link werkt alleen na inloggen met je eigen portaalaccount. Eén antwoord per investeerder-unit.</p>
    </div>
  `;
  const text = [
    "Er is groepsoverleg aangevraagd via een Portal Call. De Ja/Nee-stemming is gepauzeerd.",
    "",
    title,
    "",
    "Geef in het portaal aan op welke van deze momenten jullie unit kan:",
    ...slotLines,
    "",
    link,
    "",
    "De link werkt alleen na inloggen met je eigen portaalaccount. Eén antwoord per investeerder-unit.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

/** Ask every active member to pick Portal Call dates. Fail-soft: never throws. */
export async function sendPortalCallAvailabilityEmails(input: {
  proposalId: string;
  title: string;
  slots: string[];
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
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
  const prepared = buildPortalCallAvailabilityEmail(input);
  return sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

const PENDING_PORTAL_CALL_MAIL = "pending_portal_call_mail";

/** Queue one availability mail for a Portal Call that was already requested. */
export async function queuePortalCallAvailabilityMail(proposalId: string) {
  await readyDb();
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [PENDING_PORTAL_CALL_MAIL, proposalId],
  );
}

/** Send a queued Portal Call availability mail once. */
export async function flushPendingPortalCallMail(): Promise<MeetingMailResult | null> {
  await readyDb();
  const claimed = await sql<{ value: string }>(
    `delete from settings where key = $1 returning value`,
    [PENDING_PORTAL_CALL_MAIL],
  );
  const proposalId = claimed[0]?.value?.trim();
  if (!proposalId) return null;

  const rows = await sql<{
    id: string;
    title: string;
    status: string;
    meeting_status: string | null;
    vote_round: number;
  }>(
    `select id, title, status, meeting_status, vote_round
     from proposals where id = $1::text limit 1`,
    [proposalId],
  );
  const proposal = rows[0];
  if (!proposal || proposal.status !== "open" || proposal.meeting_status !== "collecting") {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "Portal Call staat niet meer open voor beschikbaarheid.",
    };
  }
  const slots = await sql<{ starts_at: string }>(
    `select starts_at from proposal_meeting_slots
     where proposal_id = $1::text and vote_round = $2::int
     order by sort_order`,
    [proposal.id, proposal.vote_round],
  );
  return sendPortalCallAvailabilityEmails({
    proposalId: proposal.id,
    title: proposal.title,
    slots: slots.map((slot) => slot.starts_at),
  });
}

const PENDING_PORTAL_CALL_CORRECTION = "pending_portal_call_correction_mail";

function buildPortalCallCorrectionEmail(input: {
  proposalId: string;
  title: string;
  slots: string[];
}) {
  const link = `${appOrigin()}/voorstellen/${input.proposalId}`;
  const title = input.title.trim().slice(0, 200);
  const slotLines = input.slots.map(
    (slot, index) => `${index + 1}. ${formatAmsterdamDeadline(slot)}`,
  );
  const subject = `Correctie Portal Call: ${title} is om 18:11`;
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Correctie: de tijden in de eerdere mail waren onjuist. De Portal Call is niet om 11:11, maar om 18:11 Amsterdamse tijd.</p>
      <p><strong>${escapeHtml(title)}</strong></p>
      <p>De drie voorgestelde momenten zijn:</p>
      <ul>
        ${slotLines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}
      </ul>
      <p><a href="${escapeHtml(link)}">Open het voorstel en geef je beschikbaarheid door</a></p>
      <p style="color:#666;font-size:13px">De link werkt alleen na inloggen met je eigen portaalaccount. Eén antwoord per investeerder-unit.</p>
    </div>
  `;
  const text = [
    "Correctie: de tijden in de eerdere mail waren onjuist. De Portal Call is niet om 11:11, maar om 18:11 Amsterdamse tijd.",
    "",
    title,
    "",
    "De drie voorgestelde momenten zijn:",
    ...slotLines,
    "",
    link,
    "",
    "De link werkt alleen na inloggen met je eigen portaalaccount. Eén antwoord per investeerder-unit.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

async function sendPortalCallCorrectionEmails(input: {
  proposalId: string;
  title: string;
  slots: string[];
}): Promise<MeetingMailResult> {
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
  const prepared = buildPortalCallCorrectionEmail(input);
  return sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
  });
}

/** Send a queued Portal Call time correction once. */
export async function flushPendingPortalCallCorrectionMail(): Promise<MeetingMailResult | null> {
  await readyDb();
  const claimed = await sql<{ value: string }>(
    `delete from settings where key = $1 returning value`,
    [PENDING_PORTAL_CALL_CORRECTION],
  );
  const proposalId = claimed[0]?.value?.trim();
  if (!proposalId) return null;

  const rows = await sql<{
    id: string;
    title: string;
    status: string;
    meeting_status: string | null;
    vote_round: number;
  }>(
    `select id, title, status, meeting_status, vote_round
     from proposals where id = $1::text limit 1`,
    [proposalId],
  );
  const proposal = rows[0];
  if (!proposal || proposal.status !== "open" || proposal.meeting_status !== "collecting") {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: "Portal Call staat niet meer open voor beschikbaarheid.",
    };
  }
  const slots = await sql<{ starts_at: string }>(
    `select starts_at from proposal_meeting_slots
     where proposal_id = $1::text and vote_round = $2::int
     order by sort_order`,
    [proposal.id, proposal.vote_round],
  );
  const result = await sendPortalCallCorrectionEmails({
    proposalId: proposal.id,
    title: proposal.title,
    slots: slots.map((slot) => slot.starts_at),
  });
  if (result.sent === 0) {
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [PENDING_PORTAL_CALL_CORRECTION, proposalId],
    );
  }
  return result;
}

const PENDING_MEETING_BUG_MAIL = "pending_meeting_bug_mail";

function buildMeetingBugEmail() {
  const housingLink = `${appOrigin()}/voorstellen/775dab0f-0dd6-4819-9230-7991e5b4b4ec`;
  const communityLink = `${appOrigin()}/voorstellen/5e07a949-f6db-4a9b-9cd3-abe118b401a2`;
  const meetingLink = `${appOrigin()}/online-overleg/5e07a949-f6db-4a9b-9cd3-abe118b401a2`;
  const subject = "Correctie: overlegdata te vroeg vastgezet";
  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#1a1a1a">
      <p>Door een fout in het portaal zijn twee overlegdata te vroeg vastgezet. Die fout is nu opgelost.</p>
      <p>Een admin kan een datum pas vastzetten als de eigen beschikbaarheid is opgeslagen, genoeg units hebben gereageerd, en de admin dat met een vinkje bevestigt.</p>
      <p>Wat er misging:</p>
      <ul>
        <li>Bij <strong>Focus op bewoonbaar maken</strong> is 28 december 2026 om 12:27 vastgezet, terwijl nog geen enkele unit beschikbaarheid had doorgegeven.</li>
        <li>Bij <strong>Community Online Overleg</strong> is 28 december 2026 om 18:11 vastgezet, terwijl nog maar één unit had gereageerd.</li>
      </ul>
      <p>Het moment van 28 december om 12:27 vervalt. Het overleg over het woonvoorstel nemen we mee in Community Online Overleg.</p>
      <p>Ferry kan alleen op 28 december om 18:11 Amsterdamse tijd. Als dat iedereen schikt, houden we die datum aan. Laat het weten als 28 december om 18:11 niet lukt.</p>
      <p>Op beide voorstellen is de Ja/Nee-stemming opnieuw open. Daar moet nog op gestemd worden. Niet stemmen telt na de deadline stilzwijgend als akkoord.</p>
      <ul>
        <li>Woonvoorstel: stemmen tot 6 januari 2027, 21:22 Amsterdamse tijd. <a href="${escapeHtml(housingLink)}">Open het voorstel</a></li>
        <li>Community Online Overleg: stemmen tot 6 januari 2027, 21:42 Amsterdamse tijd. <a href="${escapeHtml(communityLink)}">Open het voorstel</a></li>
      </ul>
      <p><a href="${escapeHtml(meetingLink)}">Open het online overleg</a></p>
      <p style="color:#666;font-size:13px">De links werken alleen na inloggen met je eigen portaalaccount.</p>
    </div>
  `;
  const text = [
    "Door een fout in het portaal zijn twee overlegdata te vroeg vastgezet. Die fout is nu opgelost.",
    "",
    "Een admin kan een datum pas vastzetten als de eigen beschikbaarheid is opgeslagen, genoeg units hebben gereageerd, en de admin dat met een vinkje bevestigt.",
    "",
    "Wat er misging:",
    "- Bij Focus op bewoonbaar maken is 28 december 2026 om 12:27 vastgezet, terwijl nog geen enkele unit beschikbaarheid had doorgegeven.",
    "- Bij Community Online Overleg is 28 december 2026 om 18:11 vastgezet, terwijl nog maar één unit had gereageerd.",
    "",
    "Het moment van 28 december om 12:27 vervalt. Het overleg over het woonvoorstel nemen we mee in Community Online Overleg.",
    "",
    "Ferry kan alleen op 28 december om 18:11 Amsterdamse tijd. Als dat iedereen schikt, houden we die datum aan. Laat het weten als 28 december om 18:11 niet lukt.",
    "",
    "Op beide voorstellen is de Ja/Nee-stemming opnieuw open. Daar moet nog op gestemd worden. Niet stemmen telt na de deadline stilzwijgend als akkoord.",
    `- Woonvoorstel: stemmen tot 6 januari 2027, 21:22 Amsterdamse tijd. ${housingLink}`,
    `- Community Online Overleg: stemmen tot 6 januari 2027, 21:42 Amsterdamse tijd. ${communityLink}`,
    "",
    meetingLink,
    "",
    "De links werken alleen na inloggen met je eigen portaalaccount.",
  ].join("\n");
  return { subject, html, text, bodyForLog: text };
}

/** Send the one-time correction mail about the early Portal Call locks. */
export async function flushPendingMeetingBugMail(): Promise<MeetingMailResult | null> {
  await readyDb();
  const claimed = await sql<{ value: string }>(
    `delete from settings where key = $1 returning value`,
    [PENDING_MEETING_BUG_MAIL],
  );
  if (!claimed[0]?.value) return null;

  let recipients: MailRecipient[];
  try {
    recipients = await listActiveMailRecipients();
  } catch (error) {
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [PENDING_MEETING_BUG_MAIL, "1"],
    );
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      error: error instanceof Error ? error.message : "Ontvangers laden mislukt.",
    };
  }

  const prepared = buildMeetingBugEmail();
  const result = await sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
  });
  if (result.sent === 0) {
    await sql(
      `insert into settings (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value`,
      [PENDING_MEETING_BUG_MAIL, "1"],
    );
  }
  return result;
}

/** Notify all active members that a proposal is live (title + link only). */
export async function sendProposalLiveEmails(input: {
  proposalId: string;
  title: string;
  endsAt: string;
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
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

  const prepared = buildProposalLiveEmail(input);
  return sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients,
    actor: input.actor,
  });
}

/** Reminder only to members who have not voted yet. */
export async function sendProposalReminderEmails(input: {
  proposalId: string;
  title: string;
  endsAt: string;
  recipients: MailRecipient[];
  actor?: SessionUser | null;
}): Promise<MeetingMailResult> {
  const prepared = buildProposalReminderEmail(input);
  return sendPreparedMail({
    kind: "proposal",
    subject: prepared.subject,
    html: prepared.html,
    text: prepared.text,
    bodyForLog: prepared.bodyForLog,
    recipients: input.recipients,
    actor: input.actor,
  });
}

const PENDING_KEY = "pending_targeted_mail";

/** One-shot queue processed when an admin opens Beheer (after deploy). */
export async function queueTargetedMail(payload: {
  title: string;
  body: string;
  emails: string[];
}) {
  await readyDb();
  await sql(
    `insert into settings (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    [PENDING_KEY, JSON.stringify(payload)],
  );
}

/** Deliver any queued targeted mail; returns a short status for the UI. */
export async function processPendingTargetedMail(
  actor: SessionUser,
): Promise<string | null> {
  await readyDb();
  const rows = await sql<{ value: string }>(
    `select value from settings where key = $1 limit 1`,
    [PENDING_KEY],
  );
  const raw = rows[0]?.value?.trim();
  if (!raw) return null;

  let payload: { title?: string; body?: string; emails?: string[] };
  try {
    payload = JSON.parse(raw) as {
      title?: string;
      body?: string;
      emails?: string[];
    };
  } catch {
    await sql(`delete from settings where key = $1`, [PENDING_KEY]);
    return "Wachtrij-mail ongeldig — gewist.";
  }

  // Clear first so a retry loop cannot spam.
  await sql(`delete from settings where key = $1`, [PENDING_KEY]);

  const result = await sendTargetedMemberMail({
    title: payload.title ?? "",
    body: payload.body ?? "",
    emails: payload.emails ?? [],
    actor,
  });

  if (!result.configured) {
    return result.error || "E-mail niet geconfigureerd.";
  }
  if (result.error && result.sent === 0) {
    return `Mail naar wachtrij mislukt: ${result.error}`;
  }
  return `Wachtrij-mail verstuurd naar ${result.sent}/${result.attempted} adres(sen).`;
}
