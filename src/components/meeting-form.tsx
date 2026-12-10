"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function MeetingForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const actionLines = String(form.get("actions") || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((title) => ({ title }));

    const result = await apiRequest<{
      error?: string;
      id?: string;
      email?: {
        configured?: boolean;
        attempted?: number;
        sent?: number;
        failed?: number;
        error?: string;
      };
    }>("/api/meetings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meeting_date: form.get("meeting_date"),
        title: form.get("title"),
        attendees: form.get("attendees"),
        body: form.get("body"),
        actions: actionLines,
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

    const mail = result.data.email;
    if (!mail?.configured) {
      toast.success("Verslag opgeslagen (e-mail niet geconfigureerd)");
    } else if ((mail.failed ?? 0) > 0) {
      toast.warning(
        `Verslag opgeslagen — e-mail ${mail.sent ?? 0}/${mail.attempted ?? 0} verstuurd`,
      );
    } else if ((mail.sent ?? 0) > 0) {
      toast.success(`Verslag opgeslagen en gemaild aan ${mail.sent} leden`);
    } else {
      toast.success("Verslag opgeslagen (geen actieve ontvangers)");
    }

    if (result.data.id) router.push(`/vergaderingen/${result.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3">
      <h2 className="font-heading text-lg font-semibold">Nieuw verslag</h2>
      <Hint>
        Actiepunten: één per regel. Markdown mag in het verslag (## kopjes, lijsten).
        Bij publiceren krijgen alle actieve gebruikers een e-mailkopie.
      </Hint>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="meeting_date">Datum</Label>
          <Input
            id="meeting_date"
            name="meeting_date"
            type="date"
            defaultValue={new Date().toISOString().slice(0, 10)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="title">Titel</Label>
          <Input id="title" name="title" required />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="attendees">Aanwezigen</Label>
        <Input id="attendees" name="attendees" placeholder="Deelnemers…" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Verslag</Label>
        <Textarea id="body" name="body" rows={8} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="actions">Actiepunten (één per regel)</Label>
        <Textarea id="actions" name="actions" rows={3} placeholder="Solar uitwerken&#10;Bankrekening checken" />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Publiceren"}
      </Button>
    </form>
  );
}
