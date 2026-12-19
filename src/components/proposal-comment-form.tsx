"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ProposalCommentForm({ proposalId }: { proposalId: string }) {
  const router = useRouter();
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = comment.trim();
    if (!text) {
      toast.error("Schrijf eerst een opmerking.");
      return;
    }
    setLoading(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposalId}/comment`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: text }),
      },
    );
    setLoading(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opmerking opslaan mislukt");
      return;
    }
    setComment("");
    toast.success("Opmerking toegevoegd. De unitstem blijft hetzelfde.");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-2">
      <Label htmlFor="unit-extra-comment">Extra opmerking van jou</Label>
      <Textarea
        id="unit-extra-comment"
        rows={3}
        maxLength={5000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Jullie unit heeft al gestemd. Je kunt hier nog een opmerking of vraag toevoegen."
      />
      <p className="text-xs text-muted-foreground">
        Dit is geen nieuwe stem. De keuze van jullie unit blijft staan.
      </p>
      <Button type="submit" disabled={loading || comment.trim().length === 0}>
        {loading ? "Bezig…" : "Opmerking toevoegen"}
      </Button>
    </form>
  );
}
