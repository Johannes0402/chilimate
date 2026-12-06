"use client";

import { apiFetch } from "@/lib/api-fetch";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "reset">("login");

  async function onLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.needsSetup) {
          router.push("/setup");
          return;
        }
        toast.error(data.error || "Inloggen mislukt");
        return;
      }
      toast.success(`Welkom ${data.user.name}`);
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Netwerkfout — probeer opnieuw");
    } finally {
      setLoading(false);
    }
  }

  async function onReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    try {
      const res = await apiFetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email") }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Aanvraag mislukt");
        return;
      }
      toast.success(
        data.message ||
          "Aanvraag ontvangen. Een admin moet de reset goedkeuren.",
      );
      setMode("login");
    } catch {
      toast.error("Netwerkfout — probeer opnieuw");
    } finally {
      setLoading(false);
    }
  }

  if (mode === "reset") {
    return (
      <form onSubmit={onReset} className="mt-6 space-y-4">
        <p className="text-sm text-muted-foreground">
          Vraag een reset aan. Een admin keurt goed en zet een nieuw wachtwoord —
          er wordt niets automatisch gemaild.
        </p>
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="jij@example.com"
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Bezig…" : "Reset aanvragen"}
        </Button>
        <button
          type="button"
          className="w-full text-sm text-[var(--canopy)] underline-offset-2 hover:underline"
          onClick={() => setMode("login")}
        >
          Terug naar inloggen
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onLogin} className="mt-6 space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="jij@example.com"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Wachtwoord</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? "Bezig…" : "Naar het portaal"}
      </Button>
      <button
        type="button"
        className="w-full text-sm text-[var(--canopy)] underline-offset-2 hover:underline"
        onClick={() => setMode("reset")}
      >
        Wachtwoord vergeten?
      </button>
    </form>
  );
}
