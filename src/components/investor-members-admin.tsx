"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import type { AppUser, Investor, InvestorMember } from "@/lib/types";

export function InvestorMembersAdmin({
  users,
  investors,
  members,
}: {
  users: AppUser[];
  investors: Investor[];
  members: InvestorMember[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const byUser = new Map(members.map((m) => [m.user_id, m]));

  async function save(userId: string, investorId: string) {
    setBusyId(userId);
    const result = await apiRequest<{ error?: string }>(
      "/api/admin/investor-members",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          investor_id: investorId || null,
        }),
      },
    );
    setBusyId(null);
    if (result.networkError) {
      toast.error("Netwerkfout");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(investorId ? "Gekoppeld" : "Ontkoppeld");
    router.refresh();
  }

  const activeUsers = users.filter((u) => u.active);

  return (
    <section className="mt-10 rounded-2xl border bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-lg font-semibold">
        Stemrecht: account → investeerder-unit
      </h2>
      <Hint>
        Elke unit (zoals Ferry/Yashodra) heeft één stem. Koppel hier welke
        portal-accounts bij welke unit horen, zodat partners niet dubbel
        stemmen.
      </Hint>
      <ul className="mt-4 space-y-3">
        {activeUsers.map((user) => {
          const current = byUser.get(user.id)?.investor_id ?? "";
          return (
            <li
              key={user.id}
              className="flex flex-col gap-2 rounded-xl border px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="font-medium">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className="h-10 min-w-[12rem] rounded-md border border-input bg-background px-3 text-sm"
                  defaultValue={current}
                  id={`unit-${user.id}`}
                  disabled={busyId === user.id}
                >
                  <option value="">— geen stemrecht —</option>
                  {investors.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.display_name}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  disabled={busyId === user.id}
                  onClick={() => {
                    const el = document.getElementById(
                      `unit-${user.id}`,
                    ) as HTMLSelectElement | null;
                    void save(user.id, el?.value ?? "");
                  }}
                >
                  {busyId === user.id ? "…" : "Opslaan"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
