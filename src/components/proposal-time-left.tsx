"use client";

import { useEffect, useState } from "react";
import {
  proposalTimeLeft,
  type ProposalTimeTone,
} from "@/lib/proposal-time";

const TONE: Record<
  ProposalTimeTone,
  { panel: string; text: string; bar: string; track: string }
> = {
  green: {
    panel: "border-[#1f5c45]/35 bg-[#e7f4ec]",
    text: "text-[#143d2e]",
    bar: "bg-[#1f5c45]",
    track: "bg-[#1f5c45]/15",
  },
  orange: {
    panel: "border-[#c46a1b]/40 bg-[#fff1e0]",
    text: "text-[#6b3408]",
    bar: "bg-[#c46a1b]",
    track: "bg-[#c46a1b]/15",
  },
  red: {
    panel: "border-[#b42318]/40 bg-[#fdecea]",
    text: "text-[#7a160f]",
    bar: "bg-[#b42318]",
    track: "bg-[#b42318]/15",
  },
};

export function ProposalTimeLeft({
  startsAt,
  endsAt,
  nowIso,
}: {
  startsAt: string;
  endsAt: string;
  nowIso: string;
}) {
  const [nowMs, setNowMs] = useState(() => new Date(nowIso).getTime());

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const time = proposalTimeLeft(startsAt, endsAt, nowMs);
  const tone = TONE[time.tone];

  return (
    <div
      className={`mt-3 rounded-xl border px-3 py-2.5 ${tone.panel}`}
      aria-label={`${time.remainingLabel}. ${time.phase}.`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className={`text-sm font-semibold ${tone.text}`}>{time.remainingLabel}</p>
        <p className={`text-xs font-medium ${tone.text}`}>{time.phase}</p>
      </div>
      <div
        className={`mt-2 h-2 overflow-hidden rounded-full ${tone.track}`}
        aria-hidden
      >
        <div
          className={`h-full rounded-full ${tone.bar}`}
          style={{ width: `${time.remainingPercent}%` }}
        />
      </div>
    </div>
  );
}
