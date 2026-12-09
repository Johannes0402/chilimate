"use client";

import { apiRequest } from "@/lib/api-fetch";
import { money, num } from "@/lib/format";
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

type InvestorRow = {
  id: string;
  display_name: string;
  target_usd: string;
  contributed_usd?: string;
  notes: string;
  active: boolean;
};

export function InvestorsAdmin({ investors }: { investors: InvestorRow[] }) {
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
    <div className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3">
      <h2 className="font-heading text-lg font-semibold">Actief / inactief</h2>
      <Hint>
        Inactieve units verdwijnen uit overzichten en jaarbijdrage, maar hun historische
        inleg blijft in de totalen staan.
      </Hint>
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
                {inv.notes ? (
                  <p className="mt-1 max-w-md text-xs text-muted-foreground whitespace-pre-wrap">
                    {inv.notes}
                  </p>
                ) : null}
              </TableCell>
              <TableCell>{money(num(inv.contributed_usd ?? "0"))}</TableCell>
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
  );
}
