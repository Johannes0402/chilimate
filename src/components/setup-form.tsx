"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SetupForm({
  bootstrapReady,
  setupCodeLength,
}: {
  bootstrapReady: boolean;
  setupCodeLength: number;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const raw = form.get("bootstrapSecret");
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapSecret: typeof raw === "string" ? raw : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Setup mislukt");
        return;
      }
      toast.success("Admin-account aangemaakt");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Netwerkfout");
    } finally {
      setLoading(false);
    }
  }

  if (!bootstrapReady) {
    return (
      <p className="mt-6 rounded-lg bg-secondary/70 px-3 py-2 text-sm text-muted-foreground">
        Setup wacht op secrets:{" "}
        <code className="text-foreground">SETUP_BOOTSTRAP_SECRET</code> en{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_PASSWORD</code>{" "}
        (wachtwoord voor johannes0402@proton.me).
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        Dit activeert admin{" "}
        <span className="font-medium text-foreground">johannes0402@proton.me</span>{" "}
        met het wachtwoord uit{" "}
        <code className="text-foreground">ADMIN_BOOTSTRAP_PASSWORD</code>. In het
        veld hieronder hoort alleen{" "}
        <code className="text-foreground">SETUP_BOOTSTRAP_SECRET</code>
        {setupCodeLength > 0 ? ` (${setupCodeLength} tekens)` : ""}.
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
