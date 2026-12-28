"use client";

import { apiRequest } from "@/lib/api-fetch";
import { EuroAmount } from "@/components/euro-amount";
import { num, type FxRates } from "@/lib/format";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function LinkedAccounts({
  labels,
  active,
}: {
  labels: string[];
  active: boolean;
}) {
  if (labels.length === 0) {
    return (
      <p className="mt-1 text-xs text-[#8a5a28]">
        {active
          ? "Nog geen account gekoppeld — deze unit kan nog niet stemmen."
          : "Geen account gekoppeld."}
      </p>
    );
  }
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      Stemrecht: {labels.join(", ")}
    </p>
  );
}

type InvestorRow = {
  id: string;
  display_name: string;
  target_usd: string;
  contributed_usd?: string;
  contributed_eur?: string;
  notes: string;
  active: boolean;
};

export function InvestorsAdmin({
  investors,
  members,
  rates,
}: {
  investors: InvestorRow[];
  members: { investor_id: string; user_name?: string | null; user_email?: string | null }[];
  rates: FxRates;
}) {
  const linkedByInvestor = new Map<string, string[]>();
  for (const member of members) {
    const label = [member.user_name, member.user_email].filter(Boolean).join(" · ");
    if (!label) continue;
    const current = linkedByInvestor.get(member.investor_id) ?? [];
    current.push(label);
    linkedByInvestor.set(member.investor_id, current);
  }
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function setActive(id: string, active: boolean) {
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/investors/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Bijwerken mislukt");
      return;
    }
    toast.success(active ? "Investeerder geactiveerd" : "Investeerder gedeactiveerd (inleg blijft)");
    router.refresh();
  }

  return (
    <div className="rounded-2xl border bg-card/90 p-4 shadow-sm space-y-3 sm:p-5">
      <h2 className="font-heading text-lg font-semibold">Actief / inactief</h2>
      <Hint>
        Inactieve units verdwijnen uit overzichten en jaarbijdrage, maar hun historische
        inleg blijft in de totalen staan.
      </Hint>

      <div className="space-y-3 md:hidden">
        {investors.map((inv) => (
          <article
            key={inv.id}
            className={`rounded-xl border bg-background/70 p-3 ${
              inv.active ? "" : "opacity-70"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-medium">{inv.display_name}</p>
                <LinkedAccounts labels={linkedByInvestor.get(inv.id) ?? []} active={inv.active} />
                <p className="mt-1 text-sm text-muted-foreground">
                  Ingelegd{" "}
                  <EuroAmount
                    eur={num(inv.contributed_eur ?? inv.contributed_usd ?? "0")}
                    rates={rates}
                  />
                </p>
              </div>
              {inv.active ? (
                <Badge className="bg-[var(--canopy)] text-white">Actief</Badge>
              ) : (
                <Badge variant="outline">Inactief</Badge>
              )}
            </div>
            {inv.notes ? (
              <p className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap">
                {inv.notes}
              </p>
            ) : null}
            <Button
              className="mt-3 h-11 w-full"
              variant="outline"
              disabled={busy === inv.id}
              onClick={() => setActive(inv.id, !inv.active)}
            >
              {inv.active ? "Deactiveren" : "Activeren"}
            </Button>
          </article>
        ))}
      </div>

      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unit</TableHead>
              <TableHead>Ingelegd</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {investors.map((inv) => (
              <TableRow key={inv.id} className={inv.active ? undefined : "opacity-70"}>
                <TableCell>
                  <p className="font-medium">{inv.display_name}</p>
                  <LinkedAccounts labels={linkedByInvestor.get(inv.id) ?? []} active={inv.active} />
                  {inv.notes ? (
                    <p className="mt-1 max-w-md text-xs text-muted-foreground whitespace-pre-wrap">
                      {inv.notes}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <EuroAmount
                    eur={num(inv.contributed_eur ?? inv.contributed_usd ?? "0")}
                    rates={rates}
                  />
                </TableCell>
                <TableCell>
                  {inv.active ? (
                    <Badge className="bg-[var(--canopy)] text-white">Actief</Badge>
                  ) : (
                    <Badge variant="outline">Inactief</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy === inv.id}
                    onClick={() => setActive(inv.id, !inv.active)}
                  >
                    {inv.active ? "Deactiveren" : "Activeren"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
