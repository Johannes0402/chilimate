"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DueStatusBadge } from "@/components/due-status-badge";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { money } from "@/lib/format";
import type { DueStatus, SessionUser } from "@/lib/types";

const MONTHS = [
  "jan", "feb", "mrt", "apr", "mei", "jun",
  "jul", "aug", "sep", "okt", "nov", "dec",
];

export function DuesManager({
  user,
  year,
  annualDueUsd,
  monthlyDueUsd,
  status,
  investors,
}: {
  user: SessionUser;
  year: number;
  annualDueUsd: number;
  monthlyDueUsd: number;
  status: DueStatus[];
  investors: Array<{ id: string; display_name: string }>;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [investorId, setInvestorId] = useState(investors[0]?.id ?? "");
  const [mode, setMode] = useState<"month" | "year" | "custom">("month");
  const [month, setMonth] = useState("jan");
  const [amount, setAmount] = useState(String(Math.round((annualDueUsd / 12) * 100) / 100));
  const [paidOn, setPaidOn] = useState(`${year}-01-01`);

  const totals = useMemo(() => {
    const paid = status.reduce((s, d) => s + d.paid_usd, 0);
    const due = status.reduce((s, d) => s + d.remaining_usd, 0);
    return { paid, due };
  }, [status]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (user.role !== "admin") return;
    setLoading(true);
    try {
      const res = await apiFetch("/api/dues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          investor_id: investorId,
          year,
          mode,
          amount_usd: mode === "custom" ? Number(amount) : undefined,
          period_label: mode === "month" ? month : mode === "year" ? "jaar" : "custom",
          paid_on: paidOn,
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Opslaan mislukt");
        return;
      }
      toast.success("Bijdrage geregistreerd");
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setLoading(false);
    }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Jaardoel / persoon</p>
          <p className="font-heading mt-1 text-2xl font-semibold">{money(annualDueUsd)}</p>
          <Hint>Of {money(monthlyDueUsd)} per maand (jaar / 12).</Hint>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Ontvangen {year}</p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[var(--canopy)]">
            {money(totals.paid)}
          </p>
        </div>
        <div className="rounded-2xl border bg-card p-4">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Nog due {year}</p>
          <p className="font-heading mt-1 text-2xl font-semibold text-[#b42318]">
            {money(totals.due)}
          </p>
        </div>
      </div>

      <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Status per investeerder</h2>
        <Hint>
          Balk toont voortgang richting {money(annualDueUsd)}. “Due” = nog niets of restopen
          voor dit kalenderjaar.
        </Hint>
        <Table className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead>Investeerder</TableHead>
              <TableHead>Voortgang</TableHead>
              <TableHead>Betaald</TableHead>
              <TableHead>Nog due</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {status.map((d) => {
              const pct = Math.min(100, (d.paid_usd / d.annual_due) * 100);
              return (
                <TableRow key={d.investor_id}>
                  <TableCell className="font-medium">{d.display_name}</TableCell>
                  <TableCell className="min-w-[140px]">
                    <div className="h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full ${
                          d.status === "betaald"
                            ? "bg-[var(--canopy)]"
                            : d.status === "deels"
                              ? "bg-[#c9844c]"
                              : "bg-[#b42318]/40"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      ~{d.months_covered.toFixed(1)} / 12 maanden
                    </p>
                  </TableCell>
                  <TableCell>{money(d.paid_usd)}</TableCell>
                  <TableCell>{money(d.remaining_usd)}</TableCell>
                  <TableCell>
                    <DueStatusBadge status={d.status} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </section>

      {user.role === "admin" ? (
        <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Betaling registreren</h2>
          <Hint>
            Kies maandbijdrage (~{money(monthlyDueUsd)}) of hele jaarbijdrage
            ({money(annualDueUsd)}). Alleen admins kunnen boeken.
          </Hint>
          <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Investeerder</Label>
              <Select value={investorId} onValueChange={setInvestorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Kies…" />
                </SelectTrigger>
                <SelectContent>
                  {investors.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select
                value={mode}
                onValueChange={(v) => {
                  const m = v as "month" | "year" | "custom";
                  setMode(m);
                  if (m === "month") setAmount(String(Math.round(monthlyDueUsd * 100) / 100));
                  if (m === "year") setAmount(String(annualDueUsd));
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">1 maand</SelectItem>
                  <SelectItem value="year">Heel jaar</SelectItem>
                  <SelectItem value="custom">Afwijkend bedrag</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {mode === "month" ? (
              <div className="space-y-2">
                <Label>Maand</Label>
                <Select value={month} onValueChange={setMonth}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m} {year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label>Betaaldatum</Label>
              <Input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            </div>
            {mode === "custom" ? (
              <div className="space-y-2">
                <Label>Bedrag (USD)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Bedrag</Label>
                <p className="rounded-md border bg-secondary/40 px-3 py-2 text-sm">
                  {mode === "year" ? money(annualDueUsd) : money(monthlyDueUsd)}
                </p>
              </div>
            )}
            <div className="md:col-span-2">
              <Button type="submit" disabled={loading || !investorId}>
                {loading ? "Bezig…" : "Registreren"}
              </Button>
            </div>
          </form>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">
          Je kunt de status zien. Een admin boekt betalingen zodra ze binnen zijn.
        </p>
      )}
    </div>
  );
}
