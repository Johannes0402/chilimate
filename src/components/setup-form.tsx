"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SetupForm() {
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
          password: form.get("password"),
          confirm: form.get("confirm"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Setup mislukt");
        return;
      }
      toast.success("Admins aangemaakt — welkom");
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Netwerkfout");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <p className="rounded-lg bg-secondary/70 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        Dit maakt admin-accounts voor{" "}
        <span className="font-medium text-foreground">tessafrunt@proton.me</span> en{" "}
        <span className="font-medium text-foreground">johannes0402@proton.me</span>{" "}
        met het wachtwoord dat jij hier kiest. Bewaar het veilig buiten deze site.
      </p>
      <div className="space-y-2">
        <Label htmlFor="password">Nieuw wachtwoord</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">Bevestig wachtwoord</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Bezig…" : "Accounts aanmaken"}
      </Button>
    </form>
  );
}
