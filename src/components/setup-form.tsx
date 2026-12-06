"use client";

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
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bootstrapSecret: form.get("bootstrapSecret"),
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
        met het wachtwoord uit Secrets. Geen open registratie — later voeg je
        gebruikers alleen toe onder Beheer.
      </p>
      <div className="space-y-2">
        <Label htmlFor="bootstrapSecret">Setup-code</Label>
        <Input
          id="bootstrapSecret"
          name="bootstrapSecret"
          type="password"
          autoComplete="off"
          required
          placeholder="Zelfde waarde als SETUP_BOOTSTRAP_SECRET"
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Bezig…" : "Admin activeren"}
      </Button>
    </form>
  );
}
