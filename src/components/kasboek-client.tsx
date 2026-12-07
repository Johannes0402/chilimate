"use client";

import { apiRequest } from "@/lib/api-fetch";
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
import {
  APP_CURRENCIES,
  CATEGORIES,
  currencyLabel,
  formatDate,
  money,
  toUsd,
  type AppCurrency,
  type FxRates,
} from "@/lib/format";
import { RECEIPT_MAX_BYTES } from "@/lib/receipts";
import type { LedgerTransaction, SessionUser } from "@/lib/types";

function hasReceipt(t: LedgerTransaction) {
  if (t.has_receipt === true || t.has_receipt === "t" || t.has_receipt === "true") {
    return true;
  }
  return Boolean(t.receipt_name);
}

async function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Bestand lezen mislukt"));
    reader.readAsDataURL(file);
  });
}

function mimeFromFile(file: File) {
  if (file.type) return file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".heic")) return "image/heic";
  if (name.endsWith(".heif")) return "image/heif";
  return "application/octet-stream";
}

export function KasboekClient({
  user,
  transactions,
  fxRates,
}: {
  user: SessionUser;
  transactions: LedgerTransaction[];
  fxRates: FxRates;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [loading, setLoading] = useState(false);
  const [currency, setCurrency] = useState<AppCurrency>("USD");
  const [amountDraft, setAmountDraft] = useState("");
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [direction, setDirection] = useState<"in" | "uit">("uit");
  const [funding, setFunding] = useState<"kas" | "voorgeschoten">("kas");
  const [asApproved, setAsApproved] = useState(false);
  const [receiptName, setReceiptName] = useState<string>("");

  const rows = useMemo(() => {
    if (filter === "all") return transactions;
    return transactions.filter((t) => t.status === filter);
  }, [filter, transactions]);

  const usdPreview = useMemo(() => {
    const amount = Number(amountDraft);
    if (!Number.isFinite(amount) || amount <= 0 || currency === "USD") return null;
    return toUsd(amount, currency, fxRates);
  }, [amountDraft, currency, fxRates]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const file = form.get("receipt");
    if (!(file instanceof File) || file.size === 0) {
      toast.error("Factuur of bon (PDF/foto) is verplicht.");
      return;
    }
    if (file.size > RECEIPT_MAX_BYTES) {
      toast.error("Bijlage mag maximaal 5 MB zijn.");
      return;
    }

    setLoading(true);
    let dataUrl = "";
    try {
      dataUrl = await fileToDataUrl(file);
    } catch {
      setLoading(false);
      toast.error("Bestand kon niet worden gelezen.");
      return;
    }

    const result = await apiRequest<{ error?: string }>("/api/transactions", {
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
        receipt: {
          filename: file.name,
          mime: mimeFromFile(file),
          data_base64: dataUrl,
        },
      }),
    });
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }

    toast.success(
      user.role === "admin" && asApproved
        ? "Direct goedgekeurd geboekt"
        : "Ingediend — wacht op admin-goedkeuring",
    );
    formEl.reset();
    setReceiptName("");
    setAmountDraft("");
    setCurrency("USD");
    router.refresh();
  }

  async function review(id: string, status: "approved" | "rejected") {
    const result = await apiRequest<{ error?: string }>(`/api/transactions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(status === "approved" ? "Goedgekeurd" : "Afgewezen");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <form onSubmit={submit} className="space-y-3 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Transactie invoeren</h2>
        <Hint>
          Iedereen mag indienen. Voeg altijd een factuur of bon toe (PDF of foto).
          EUR en Córdobas (NIO) worden bij indienen omgerekend met de live
          marktkoers naar USD voor de boekhouding.
          Zonder admin-vinkje blijft de regel op “te keuren” tot een admin hem goedkeurt.
        </Hint>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2">
            <Label>Bedrag</Label>
            <Input
              name="amount"
              type="number"
              step="0.01"
              min="0"
              required
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Valuta</Label>
            <Select
              value={currency}
              onValueChange={(v) => setCurrency(v as AppCurrency)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APP_CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {currencyLabel(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {currency === "NIO" ? (
              <p className="text-xs text-muted-foreground">
                Live koers: C${" "}
                {fxRates.nioPerUsd.toLocaleString("nl-NL", {
                  maximumFractionDigits: 4,
                })}{" "}
                = $1
                {fxRates.source === "fallback" ? " (laatst opgeslagen)" : ""}
              </p>
            ) : currency === "EUR" ? (
              <p className="text-xs text-muted-foreground">
                Live koers: €1 = $
                {fxRates.eurUsd.toLocaleString("nl-NL", {
                  maximumFractionDigits: 4,
                })}
                {fxRates.source === "fallback" ? " (laatst opgeslagen)" : ""}
              </p>
            ) : null}
            {usdPreview != null ? (
              <p className="text-xs font-medium text-[var(--canopy)]">
                Wordt geboekt als {money(usdPreview, "USD")}
              </p>
            ) : null}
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
        <div className="space-y-2">
          <Label htmlFor="receipt">Factuur / bon (verplicht)</Label>
          <Input
            id="receipt"
            name="receipt"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp"
            required
            onChange={(e) => setReceiptName(e.target.files?.[0]?.name ?? "")}
          />
          <p className="text-xs text-muted-foreground">
            PDF of foto, max. 5 MB
            {receiptName ? ` · gekozen: ${receiptName}` : ""}
          </p>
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
                      {t.currency !== "USD"
                        ? ` · bon ${money(t.amount, t.currency)}`
                        : ""}
                    </p>
                    {hasReceipt(t) ? (
                      <a
                        href={`/api/transactions/${t.id}/receipt`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-block text-xs font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
                      >
                        Bewijs: {t.receipt_name || "bijlage openen"}
                      </a>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">Geen bijlage</p>
                    )}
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
