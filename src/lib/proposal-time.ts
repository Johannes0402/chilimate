export type ProposalTimeTone = "green" | "orange" | "red";

export type ProposalTimeLeft = {
  tone: ProposalTimeTone;
  phase: string;
  remainingLabel: string;
  /** Share of the voting window that is still left, 0–100. */
  remainingPercent: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const LAST_DAYS_MS = 3 * DAY_MS;

function formatRemaining(remainingMs: number) {
  if (remainingMs <= 0) return "Stemtermijn is voorbij";
  const totalMinutes = Math.floor(remainingMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes - days * 60 * 24) / 60);
  if (days >= 1 && hours >= 1) {
    return `Nog ${days} dag${days === 1 ? "" : "en"} en ${hours} uur te stemmen`;
  }
  if (days >= 1) {
    return `Nog ${days} dag${days === 1 ? "" : "en"} te stemmen`;
  }
  if (hours >= 1) {
    return `Nog ${hours} uur te stemmen`;
  }
  return "Minder dan 1 uur te stemmen";
}

export function proposalCardToneClass(tone: ProposalTimeTone) {
  if (tone === "red") return "border-[#b42318]/55";
  if (tone === "orange") return "border-[#c46a1b]/55";
  return "border-[#1f5c45]/45";
}

/** Green in the first half, orange after halfway, red in the last 3 days. */
export function proposalTimeLeft(
  startsAt: string,
  endsAt: string,
  nowMs: number,
): ProposalTimeLeft {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return {
      tone: "red",
      phase: "Stemtermijn",
      remainingLabel: "Stemtermijn onbekend",
      remainingPercent: 0,
    };
  }

  const remainingMs = end - nowMs;
  const totalMs = end - start;
  const remainingPercent = Math.max(
    0,
    Math.min(100, Math.round((remainingMs / totalMs) * 100)),
  );
  const halfway = start + totalMs / 2;

  let tone: ProposalTimeTone = "green";
  let phase = "Nieuw · eerste helft";
  if (remainingMs <= LAST_DAYS_MS) {
    tone = "red";
    phase = "Laatste 3 dagen";
  } else if (nowMs >= halfway) {
    tone = "orange";
    phase = "Na de eerste helft";
  }

  return {
    tone,
    phase,
    remainingLabel: formatRemaining(remainingMs),
    remainingPercent,
  };
}
