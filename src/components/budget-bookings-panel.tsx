"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import type { BudgetBooking } from "@/lib/budget-pots";
import { formatDate, money } from "@/lib/format";

type PotOption = { id: string; label: string };

export function BudgetBookingsPanel({
  pots,
  bookings,
  canBook,
  userId,
}: {
  pots: PotOption[];
  bookings: BudgetBooking[];
  canBook: boolean;
  userId: string;
}) {
  const router = useRouter();
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [potId, setPotId] = useState(pots[0]?.id ?? "");
  const [direction, setDirection] = useState<"bij" | "af">("bij");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(today);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await apiRequest<{ error?: string }>("/api/budget-bookings", {
      method: "POST",
      body: JSON.stringify({
        pot_id: potId,
        direction,
        amount_eur: Number(amount.replace(",", ".")),
        description,
        booking_date: date,
      }),
    });
    setBusy(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt.");
      return;
    }
    toast.success("Budgetboeking ingediend. De andere financiële admin moet die nog keuren.");
    setAmount("");
    setDescription("");
    router.refresh();
  }

  async function review(id: string, status: "approved" | "rejected") {
    setBusy(true);
    const result = await apiRequest<{ error?: string }>(`/api/budget-bookings/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Keuren mislukt.");
      return;
    }
    toast.success(status === "approved" ? "Budgetboeking goedgekeurd." : "Budgetboeking afgewezen.");
    router.refresh();
  }

  return (
    <section className="mb-8 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
      <h2 className="font-heading text-xl font-semibold">Budgetboekingen</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Bij zet geld in een potje, af haalt geld uit een potje. De kasstand blijft gelijk: dit is de
        verdeling van het budget, geen tweede kasboek. Een boeking telt pas mee na goedkeuring door
        de andere financiële admin.
      </p>

      {canBook ? (
        <form onSubmit={submit} className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="budget-pot">Potje</Label>
            <Select value={potId} onValueChange={setPotId}>
              <SelectTrigger id="budget-pot" className="w-full">
                <SelectValue placeholder="Kies een potje" />
              </SelectTrigger>
              <SelectContent>
                {pots.map((pot) => (
                  <SelectItem key={pot.id} value={pot.id}>
                    {pot.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="budget-direction">Bij of af</Label>
            <Select
              value={direction}
              onValueChange={(value) => setDirection(value === "af" ? "af" : "bij")}
            >
              <SelectTrigger id="budget-direction" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bij">Bij — geld in het potje</SelectItem>
                <SelectItem value="af">Af — geld uit het potje</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="budget-amount">Bedrag in euro</Label>
            <Input
              id="budget-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="83,00"
              required
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="budget-date">Datum</Label>
            <Input
              id="budget-date"
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </div>
          <div className="grid gap-1.5 md:col-span-2">
            <Label htmlFor="budget-note">Toelichting</Label>
            <Textarea
              id="budget-note"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Bijvoorbeeld: maandelijkse toedeling januari"
              rows={2}
            />
          </div>
          <div>
            <Button type="submit" disabled={busy || !potId}>
              Boeking indienen
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          Alleen de financiële admin, Johannes en Ferry, kan een potje bij- of afboeken.
        </p>
      )}

      <div className="mt-5 space-y-2">
        {bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen budgetboekingen. Alle potjes staan op € 0.</p>
        ) : (
          bookings.map((booking) => {
            const own = booking.created_by === userId;
            return (
              <article
                key={booking.id}
                className="flex flex-col gap-2 rounded-xl border bg-background/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {booking.direction === "bij" ? "Bij" : "Af"} {money(booking.amount_eur, "EUR")} ·{" "}
                    {booking.pot_label}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(booking.booking_date)}
                    {booking.description ? ` · ${booking.description}` : ""}
                    {booking.created_by_name ? ` · ${booking.created_by_name}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={booking.status === "approved" ? "default" : "outline"}>
                    {booking.status === "pending"
                      ? "Te keuren"
                      : booking.status === "approved"
                        ? "Goedgekeurd"
                        : "Afgewezen"}
                  </Badge>
                  {canBook && booking.status === "pending" && !own ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busy}
                        onClick={() => review(booking.id, "approved")}
                      >
                        Goedkeuren
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => review(booking.id, "rejected")}
                      >
                        Afwijzen
                      </Button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
