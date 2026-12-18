import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import {
  clearSessionCookie,
  getSessionUser,
  touchLastSeen,
} from "@/lib/auth";
import { hasPendingUnitVote } from "@/lib/queries";
import { ensureSeeded } from "@/lib/seed";
import { clearVaultUnlockCookie } from "@/lib/vault";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

const SESSION_COOKIE = "chilimate_session";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // cookies() first so the route is dynamic before any DB work at build time
  const jar = await cookies();
  const hadCookie = Boolean(jar.get(SESSION_COOKIE)?.value);
  const user = await getSessionUser();
  if (!user) {
    // Dead session cookie + middleware JWT-only check previously caused
    // / ↔ /login redirect loops (ERR_TOO_MANY_REDIRECTS). Drop the cookie.
    if (hadCookie) {
      try {
        await clearSessionCookie();
        await clearVaultUnlockCookie();
      } catch {
        // Still send the user to login even if cookie clear fails.
      }
    }
    redirect("/login");
  }
  await ensureSeeded();
  // Admin-only engagement metric; updates at most every 5 minutes per user.
  void touchLastSeen(user.id);
  let pendingUnitVote = false;
  try {
    pendingUnitVote = await hasPendingUnitVote(user.id);
  } catch (error) {
    console.error("pending unit vote check failed", error);
  }

  return (
    <div className="min-h-screen">
      <AppNav user={user} pendingUnitVote={pendingUnitVote} />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24 md:py-8 md:pb-8">
        {children}
      </main>
      <MobileBottomNav
        isAdmin={user.role === "admin"}
        pendingUnitVote={pendingUnitVote}
      />
    </div>
  );
}
