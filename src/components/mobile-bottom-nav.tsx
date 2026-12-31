"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  BookOpen,
  Compass,
  Home,
  MoreHorizontal,
  Lock,
  Lightbulb,
  ScrollText,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const primaryItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/kasboek", label: "Boeken", icon: Wallet, primary: true },
  { href: "/voorstellen", label: "Voorstellen", icon: ScrollText },
];

const memberMoreItems = [
  { href: "/budget", label: "Budget", icon: Wallet },
  { href: "/investeerders", label: "Investeerders", icon: Users },
  { href: "/community-bijdrage", label: "Jaarbijdrage", icon: BookOpen },
  { href: "/begroting", label: "Begroting", icon: BookOpen },
  { href: "/kompas", label: "Kompas", icon: Compass },
  { href: "/vergaderingen", label: "Vergaderingen", icon: BookOpen },
  { href: "/online-overleg", label: "Online overleg", icon: BookOpen },
  { href: "/weetjes", label: "Weetjes", icon: Lightbulb },
  { href: "/kluis", label: "Kluis", icon: Lock },
];

const adminMoreItem = {
  href: "/beheer/gebruikers",
  label: "Beheer",
  icon: Users,
};

/** Compact mobile dock. Hidden from md up — desktop keeps the top nav. */
export function MobileBottomNav({
  isAdmin = false,
  pendingUnitVote = false,
}: {
  isAdmin?: boolean;
  pendingUnitVote?: boolean;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const moreItems = useMemo(
    () => (isAdmin ? [...memberMoreItems, adminMoreItem] : memberMoreItems),
    [isAdmin],
  );

  const moreActive = moreItems.some((item) => pathname.startsWith(item.href));

  return (
    <>
      <nav
        aria-label="Snelmenu"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-[color-mix(in_oklab,var(--background)_92%,transparent)] px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-around gap-0.5">
          {primaryItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="flex-1">
                <Link
                  href={item.href}
                  className={cn(
                    "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] leading-tight transition-colors sm:text-xs",
                    item.primary
                      ? active
                        ? "bg-[var(--canopy)] text-white"
                        : "bg-[var(--canopy)]/12 font-medium text-[var(--canopy)]"
                      : active
                        ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
                        : "text-muted-foreground",
                  )}
                >
                  <span className="relative">
                    <Icon className="size-5" aria-hidden />
                    {item.href === "/voorstellen" && pendingUnitVote ? (
                      <span className="absolute -right-1 -top-0.5 size-2 rounded-full bg-[var(--canopy)]" />
                    ) : null}
                  </span>
                  <span>{item.label}</span>
                  {item.href === "/voorstellen" && pendingUnitVote ? (
                    <span className="sr-only">Nog stemmen</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="Meer"
              className={cn(
                "flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs transition-colors",
                moreActive
                  ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
                  : "text-muted-foreground",
              )}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              <span>Meer</span>
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="md:hidden max-h-[min(85dvh,100%)] overflow-y-auto rounded-t-2xl"
        >
          <SheetHeader>
            <SheetTitle>Meer pagina’s</SheetTitle>
          </SheetHeader>
          <nav className="mt-4 grid gap-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {moreItems.map((item) => {
              const active = pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm",
                    active
                      ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="size-5 shrink-0" aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}
