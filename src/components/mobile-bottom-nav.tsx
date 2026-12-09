"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/kasboek", label: "Boeken", icon: Wallet, primary: true },
  { href: "/community-bijdrage", label: "Bijdrage", icon: BookOpen },
];

/** Compact mobile dock so kasboek booking is one tap away. Hidden from md up. */
export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Snelmenu"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-[color-mix(in_oklab,var(--background)_92%,transparent)] px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around gap-1">
        {items.map((item) => {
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
                  "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-xs transition-colors",
                  item.primary
                    ? active
                      ? "bg-[var(--canopy)] text-white"
                      : "bg-[var(--canopy)]/12 font-medium text-[var(--canopy)]"
                    : active
                      ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
                      : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
