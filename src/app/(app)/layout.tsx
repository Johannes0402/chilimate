import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { getSessionUser } from "@/lib/auth";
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

  return (
    <div className="min-h-screen">
      <AppNav user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">{children}</main>
    </div>
  );
}
