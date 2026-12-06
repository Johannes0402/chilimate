import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { getSessionUser } from "@/lib/auth";
import { ensureSeeded } from "@/lib/seed";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await ensureSeeded();
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <AppNav user={user} />
      <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">{children}</main>
    </div>
  );
}
