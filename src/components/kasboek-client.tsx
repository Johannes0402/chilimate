"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Badge } from "@/components/ui/badge";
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
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, formatDate, money } from "@/lib/format";
import type { LedgerTransaction, SessionUser } from "@/lib/types";

export function KasboekClient({
  user,
  transactions,
}: {
  user: SessionUser;
  transactions: LedgerTransaction[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [loading, setLoading] = useState(false);
  const [currency, setCurrency] = useState<"USD" | "EUR">("USD");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [direction, setDirection] = useState<"in" | "uit">("uit");
  const [funding, setFunding] = useState<"kas" | "voorgeschoten">("kas");
  const [asApproved, setAsApproved] = useState(false);

  const rows = useMemo(() => {
    if (filter === "all") return transactions;
    return transactions.filter((t) => t.status === filter);
  }, [filter, transactions]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    try {
      const res = await apiFetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(form.get("amount")),
          currency,
          category,
          description: form.get("description"),
          funding,
          direction,
          paid_by_name: form.get("paid_by_name"),
          transaction_date: form.get("transaction_date"),
          as_approved: user.role === "admin" && asApproved,
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success(
        user.role === "admin" && asApproved
          ? "Direct goedgekeurd geboekt"
          : "Ingediend — wacht op admin-goedkeuring",
      );
      formEl.reset();
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setLoading(false);
    }
    router.refresh();
  }

  async function review(id: string, status: "approved" | "rejected") {
    try {
      const res = await apiFetch(`/api/transactions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success(status === "approved" ? "Goedgekeurd" : "Afgewezen");
    } catch {
      toast.error("Netwerkfout");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Transactie invoeren</h2>
        <Hint>
          Iedereen mag indienen. Zonder admin-vinkje blijft de regel op “te keuren”
          tot een admin hem goedkeurt — dan pas telt hij mee in kas/totalen.
        </Hint>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Bedrag</Label>
            <Input name="amount" type="number" step="0.01" min="0" required />
          </div>
          <div className="space-y-2">
            <Label>Valuta</Label>
            <Select value={currency} onValueChange={(v) => setCurrency(v as "USD" | "EUR")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USD">USD</SelectItem>
                <SelectItem value="EUR">EUR</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Datum</Label>
            <Input
              name="transaction_date"
              type="date"
              defaultValue={new Date().toISOString().slice(0, 10)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Categorie</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Richting</Label>
            <Select value={direction} onValueChange={(v) => setDirection(v as "in" | "uit")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="uit">Uitgave</SelectItem>
                <SelectItem value="in">Inkomen / storting in kas</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Betaald uit</Label>
            <Select
              value={funding}
              onValueChange={(v) => setFunding(v as "kas" | "voorgeschoten")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="kas">Community-kas</SelectItem>
                <SelectItem value="voorgeschoten">Voorgeschoten (privé)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Betaald door</Label>
            <Input name="paid_by_name" defaultValue={user.name} />
          </div>
          <div className="space-y-2">
            <Label>Omschrijving</Label>
            <Textarea name="description" rows={2} placeholder="Kort wat / waarom" />
          </div>
        </div>
        {user.role === "admin" ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 rounded border"
              checked={asApproved}
              onChange={(e) => setAsApproved(e.target.checked)}
            />
            Direct goedkeuren (admin)
          </label>
        ) : null}
        <Button type="submit" disabled={loading}>
          {loading ? "Bezig…" : "Indienen"}
        </Button>
      </form>

      <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-semibold">Kasboek</h2>
          <div className="flex gap-2">
            {(["all", "pending", "approved"] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant={filter === f ? "default" : "outline"}
                onClick={() => setFilter(f)}
              >
                {f === "all" ? "Alles" : f === "pending" ? "Te keuren" : "Goedgekeurd"}
              </Button>
            ))}
          </div>
        </div>
        <Table className="mt-4">
          <TableHeader>
            <TableRow>
              <TableHead>Datum</TableHead>
              <TableHead>Details</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">USD</TableHead>
              {user.role === "admin" ? <TableHead /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  Geen transacties in deze filter.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{formatDate(t.transaction_date)}</TableCell>
                  <TableCell>
                    <p className="font-medium">
                      {t.direction === "in" ? "+" : "−"} {t.category}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t.description || "—"} · {t.funding} · {t.paid_by_name}
                    </p>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {t.status === "approved" ? (
                        <Badge className="bg-[var(--canopy)] text-white">Goedgekeurd</Badge>
                      ) : t.status === "pending" ? (
                        <Badge className="bg-[#c9844c] text-white">Te keuren</Badge>
                      ) : (
                        <Badge variant="outline">Afgewezen</Badge>
                      )}
                      {t.status !== "pending" && t.approved_by_name ? (
                        <p className="text-xs text-muted-foreground">
                          {t.status === "approved" ? "Door" : "Afgewezen door"}{" "}
                          {t.approved_by_name}
                          {t.approved_at ? ` · ${formatDate(t.approved_at)}` : ""}
                        </p>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {money(t.amount_usd)}
                  </TableCell>
                  {user.role === "admin" ? (
                    <TableCell className="text-right">
                      {t.status === "pending" ? (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" onClick={() => review(t.id, "approved")}>
                            Goed
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => review(t.id, "rejected")}
                          >
                            Af
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
