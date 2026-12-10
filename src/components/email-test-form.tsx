"use client";

import { useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-fetch";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function EmailTestForm({ defaultTo = "" }: { defaultTo?: string }) {
  const [to, setTo] = useState(defaultTo);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const result = await apiRequest<{ error?: string; to?: string }>(
      "/api/admin/test-email",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to }),
      },
    );
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Verzenden mislukt");
      return;
    }
    toast.success(`Testmail verstuurd naar ${result.data.to ?? to}`);
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-8 rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3"
    >
      <h2 className="font-heading text-lg font-semibold">E-mailtest (Resend)</h2>
      <Hint>
        Resend verstuurt via de API — niet vanuit hun dashboard. Gebruik dit om
        DNS + API-key te controleren vóór je een echt verslag publiceert.
      </Hint>
      <div className="space-y-2">
        <Label htmlFor="test_email_to">Naar</Label>
        <Input
          id="test_email_to"
          type="email"
          required
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="naam@voorbeeld.nl"
        />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Stuur testmail"}
      </Button>
    </form>
  );
}
