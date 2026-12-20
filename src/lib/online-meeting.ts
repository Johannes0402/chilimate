export type MeetingCallMode = "portal" | "external";

export function safeOnlineMeetingNext(value: string | null | undefined) {
  if (!value) return null;
  if (!/^\/online-overleg(?:\/[A-Za-z0-9-]+)?$/.test(value)) return null;
  return value;
}

export function parseMeetingCallMode(value: unknown): MeetingCallMode | null {
  if (value === "portal" || value === "external") return value;
  return null;
}

export function parseExternalMeetingUrl(value: unknown) {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw || raw.length > 500) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function portalMeetingEmbedUrl(roomName: string) {
  const room = roomName.replace(/[^A-Za-z0-9]/g, "");
  return `https://meet.jit.si/${room}#config.prejoinPageEnabled=true`;
}
