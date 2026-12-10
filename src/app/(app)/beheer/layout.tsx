import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";

/** Entire /beheer tree is admin-only (nav links are hidden for members too). */
export default async function BeheerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") redirect("/");
  return children;
}
