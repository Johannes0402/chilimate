import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { getSessionUser, touchLastSeen } from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // cookies() first so the route is dynamic before any DB work at build time
  const user = await getSessionUser();
  if (!user) redirect("/login");
  await ensureSeeded();
  // Admin-only engagement metric; updates at most every 5 minutes per user.
  void touchLastSeen(user.id);

  return (
    <div className="min-h-screen">
      <AppNav user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24 md:py-8 md:pb-8">
        {children}
      </main>
      <MobileBottomNav isAdmin={user.role === "admin"} />
    </div>
  );
}
