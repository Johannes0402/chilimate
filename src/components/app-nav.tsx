"use client";

import { apiFetch } from "@/lib/api-fetch";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/types";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/investeerders", label: "Investeerders" },
  { href: "/community-bijdrage", label: "Jaarbijdrage" },
  { href: "/kasboek", label: "Kasboek" },
  { href: "/budget", label: "Budget" },
  { href: "/begroting", label: "Begroting" },
  { href: "/kompas", label: "Kompas" },
  { href: "/vergaderingen", label: "Vergaderingen" },
  { href: "/voorstellen", label: "Voorstellen" },
  { href: "/online-overleg", label: "Online overleg" },
  { href: "/weetjes", label: "Weetjes" },
  { href: "/kluis", label: "Kluis" },
];

export function AppNav({
  user,
  pendingUnitVote = false,
}: {
  user: SessionUser;
  pendingUnitVote?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await apiFetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navLinks = (
    <>
      {links.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/"
            : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setOpen(false)}
            className={cn(
              "rounded-md px-3 py-2 text-sm transition-colors",
              active
                ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {link.label}
            {link.href === "/voorstellen" && pendingUnitVote ? (
              <span className="ml-1.5 inline-flex items-center">
                <span className="inline-block size-2 rounded-full bg-[var(--canopy)] align-middle" />
                <span className="sr-only">Nog stemmen</span>
              </span>
            ) : null}
          </Link>
        );
      })}
      {user.role === "admin" ? (
        <Link
          href="/beheer/gebruikers"
          onClick={() => setOpen(false)}
          className={cn(
            "rounded-md px-3 py-2 text-sm transition-colors",
            pathname.startsWith("/beheer")
              ? "bg-[var(--canopy)]/15 font-medium text-[var(--canopy)]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          Beheer
        </Link>
      ) : null}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-[color-mix(in_oklab,var(--background)_88%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-3 px-4 py-2">
        <div className="flex items-center gap-3">
          <Link href="/" className="font-heading text-lg font-semibold tracking-tight text-[var(--canopy)]">
            Chilamate
          </Link>
          <nav className="hidden flex-wrap items-center gap-1 md:flex">{navLinks}</nav>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium leading-none">{user.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {user.role === "admin" ? "Admin · beheer zichtbaar" : "Lid"}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={logout} aria-label="Uitloggen">
            <LogOut className="size-4" />
          </Button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="md:hidden" aria-label="Menu">
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <nav className="mt-4 flex flex-col gap-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">{navLinks}</nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
