"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Collapse long copy behind “meer lezen” (toggle shown on mobile). */
export function MeerLezen({
  children,
  className,
  collapsedClassName = "line-clamp-2",
  labelMore = "meer lezen",
  labelLess = "minder",
}: {
  children: ReactNode;
  className?: string;
  /** Classes applied when collapsed on small screens. */
  collapsedClassName?: string;
  labelMore?: string;
  labelLess?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn(className)}>
      <div className={cn(!open && `${collapsedClassName} md:line-clamp-none`)}>
        {children}
      </div>
      <button
        type="button"
        className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-[#8f1d14] underline-offset-2 hover:underline md:hidden"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? labelLess : labelMore}
        <ChevronDown
          className={cn(
            "size-3.5 transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
    </div>
  );
}
