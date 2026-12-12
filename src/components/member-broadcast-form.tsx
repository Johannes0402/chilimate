"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-fetch";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function MemberBroadcastForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const title = String(new FormData(form).get("title") || "").trim();
    const body = String(new FormData(form).get("body") || "").trim();
    if (!title || !body) {
      toast.error("Titel en tekst zijn verplicht");
      return;
    }
    if (
      !window.confirm(
        "Deze e-mail gaat naar alle actieve leden. Weet je het zeker?",
      )
    ) {
      return;
    }

    setLoading(true);
    const result = await apiRequest<{
      error?: string;
      email?: { sent?: number; failed?: number; attempted?: number };
    }>("/api/admin/broadcast-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body }),
    });
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Verzenden mislukt");
      return;
    }

    const mail = result.data.email;
    if ((mail?.failed ?? 0) > 0) {
      toast.warning(
        `Verstuurd naar ${mail?.sent ?? 0}/${mail?.attempted ?? 0} leden`,
      );
    } else {
      toast.success(`Verstuurd naar ${mail?.sent ?? 0} leden`);
      form.reset();
    }
    router.refresh();
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-8 rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3"
    >
      <h2 className="font-heading text-lg font-semibold">Mail aan alle leden</h2>
      <Hint>
        Voor urgente zaken: titel + tekst naar ieder actief account. Verzonden
        berichten blijven hieronder zichtbaar voor admins.
      </Hint>
      <div className="space-y-2">
        <Label htmlFor="broadcast_title">Titel</Label>
        <Input
          id="broadcast_title"
          name="title"
          required
          maxLength={200}
          placeholder="Bijv. Spoed: watervoorziening"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="broadcast_body">Tekst</Label>
        <Textarea
          id="broadcast_body"
          name="body"
          required
          rows={6}
          placeholder="Schrijf het bericht aan alle leden…"
        />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Verstuur aan alle leden"}
      </Button>
    </form>
  );
}
