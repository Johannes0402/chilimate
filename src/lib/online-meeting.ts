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

/**
 * Direct Jitsi URL. Embedding a Jitsi host disconnects the call after 5 minutes.
 * meet.jit.si room pages returned Cloudflare 502 on 28 Dec 2026, so portal calls
 * open on meet.ffmuc.net instead.
 */
export function portalMeetingJoinUrl(roomName: string) {
  const room = roomName.replace(/[^A-Za-z0-9]/g, "");
  return `https://meet.ffmuc.net/${room}#config.prejoinPageEnabled=true`;
}
