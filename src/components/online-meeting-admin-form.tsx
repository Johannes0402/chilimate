"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function OnlineMeetingAdminForm({
  proposalId,
  initialMode,
  initialUrl,
}: {
  proposalId: string;
  initialMode: "portal" | "external";
  initialUrl: string | null;
}) {
  const router = useRouter();
  const [callMode, setCallMode] = useState(initialMode);
  const [externalUrl, setExternalUrl] = useState(initialUrl ?? "");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/proposals/${proposalId}/meeting/call`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          call_mode: callMode,
          external_url: callMode === "external" ? externalUrl.trim() : undefined,
        }),
      },
    );
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt");
      return;
    }
    toast.success("Gesprek bijgewerkt");
    router.refresh();
  }

  return (
    <form
      className="mt-6 space-y-3 rounded-2xl border bg-card/90 p-5 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <h2 className="font-heading text-lg font-semibold">Gesprek aanpassen</h2>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="radio"
          name="admin-call-mode"
          className="mt-1 size-4 accent-[var(--canopy)]"
          checked={callMode === "portal"}
          onChange={() => setCallMode("portal")}
        />
        <span>Gesprek via het portaal</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="radio"
          name="admin-call-mode"
          className="mt-1 size-4 accent-[var(--canopy)]"
          checked={callMode === "external"}
          onChange={() => setCallMode("external")}
        />
        <span>Afwijken met een andere link</span>
      </label>
      {callMode === "external" ? (
        <div className="space-y-1">
          <Label htmlFor="admin-external-url">https-link</Label>
          <Input
            id="admin-external-url"
            type="url"
            value={externalUrl}
            onChange={(event) => setExternalUrl(event.target.value)}
            placeholder="https://"
          />
        </div>
      ) : null}
      <Button type="submit" disabled={busy}>
        {busy ? "Bezig…" : "Gesprek opslaan"}
      </Button>
    </form>
  );
}
