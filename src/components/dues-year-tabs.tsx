"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

/** Year switcher for /community-bijdrage?year=… */
export function DuesYearTabs({
  years,
  activeYear,
}: {
  years: number[];
  activeYear: number;
}) {
  return (
    <nav
      aria-label="Jaar jaarbijdrage"
      className="mb-6 inline-flex w-full max-w-md rounded-xl border border-border/80 bg-muted/60 p-1 sm:w-auto"
    >
      {years.map((y) => {
        const active = y === activeYear;
        const label =
          y === years[0] ? `${y} (huidig)` : y === years[0]! + 1 ? `${y} (komend)` : String(y);
        return (
          <Link
            key={y}
            href={`/community-bijdrage?year=${y}`}
            className={cn(
              "flex-1 rounded-lg px-4 py-2.5 text-center text-sm font-medium transition-colors sm:flex-none",
              active
                ? "bg-[var(--canopy)] text-white shadow-sm"
                : "text-muted-foreground hover:bg-background/80 hover:text-foreground",
            )}
            aria-current={active ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
