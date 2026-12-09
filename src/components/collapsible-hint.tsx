"use client";

import { useState } from "react";
import { Info } from "lucide-react";

/** Hint that starts collapsed on mobile; always fully visible from md up. */
export function CollapsibleHint({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <p className="mt-2 hidden items-start gap-2 text-sm leading-relaxed text-muted-foreground md:flex">
        <Info className="mt-0.5 size-4 shrink-0 text-[var(--lake)]" aria-hidden />
        <span>{children}</span>
      </p>
      <div className="mt-2 md:hidden">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-[var(--lake)]"
        >
          <Info className="size-4 shrink-0" aria-hidden />
          {open ? "Minder info" : "Meer info"}
        </button>
        {open ? (
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{children}</p>
        ) : null}
      </div>
    </>
  );
}
