"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ProposalDeleteButton({
  proposalId,
  title,
  voteCount = 0,
  redirectToList = false,
}: {
  proposalId: string;
  title: string;
  voteCount?: number;
  redirectToList?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    const votes =
      voteCount > 0
        ? ` Er ${voteCount === 1 ? "is al 1 stem" : `zijn al ${voteCount} stemmen`} uitgebracht; die verdwijnen ook.`
        : "";
    const ok = window.confirm(
      `“${title}” verwijderen? Stemmen, opmerkingen en de bijlage verdwijnen mee.${votes} Dit kan niet ongedaan worden gemaakt.`,
    );
    if (!ok) return;

    setBusy(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposalId}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Verwijderen mislukt.");
      return;
    }
    toast.success("Voorstel verwijderd.");
    if (redirectToList) router.push("/voorstellen");
    router.refresh();
  }

  return (
    <Button
      type="button"
      variant="destructive"
      disabled={busy}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void remove();
      }}
    >
      {busy ? "Bezig…" : "Verwijderen"}
    </Button>
  );
}
