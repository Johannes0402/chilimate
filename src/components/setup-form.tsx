"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SetupForm({ bootstrapReady }: { bootstrapReady: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const raw = form.get("bootstrapSecret");
    try {
      const res = await apiFetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapSecret: typeof raw === "string" ? raw : "",
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Setup mislukt");
        return;
      }
      toast.success("Admin-account aangemaakt");
      router.push("/");
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setLoading(false);
    }
    router.refresh();
  }

  if (!bootstrapReady) {
    return (
      <p className="mt-6 rounded-lg bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
        Setup wacht op secrets:{" "}
        <code className="text-foreground">SETUP_BOOTSTRAP_SECRET</code>,{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_EMAIL</code> en{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_PASSWORD</code>.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        Dit activeert het admin-account uit{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_EMAIL</code> met het
        wachtwoord uit{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_PASSWORD</code>. Hieronder
        hoort alleen{" "}
        <code className="text-foreground">SETUP_BOOTSTRAP_SECRET</code>.
      </p>
      <div className="space-y-2">
        <Label htmlFor="bootstrapSecret">Setup-code (SETUP_BOOTSTRAP_SECRET)</Label>
        <Input
          id="bootstrapSecret"
          name="bootstrapSecret"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          placeholder="Niet het admin-wachtwoord"
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Bezig…" : "Admin activeren"}
      </Button>
    </form>
  );
}
