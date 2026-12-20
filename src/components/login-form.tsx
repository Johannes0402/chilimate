"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ nextPath = "/" }: { nextPath?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [error, setError] = useState<string | null>(null);

  async function onLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const result = await apiRequest<{
      error?: string;
      needsSetup?: boolean;
      user?: { name: string };
    }>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: form.get("email"),
        password: form.get("password"),
      }),
    });
    setLoading(false);

    if (result.networkError) {
      const message = "Netwerkfout — probeer opnieuw";
      setError(message);
      toast.error(message);
      return;
    }
    if (!result.ok) {
      if (result.data.needsSetup) {
        router.push("/setup");
        return;
      }
      const message = result.data.error || "Inloggen mislukt";
      setError(message);
      toast.error(message);
      return;
    }
    toast.success(`Welkom ${result.data.user?.name ?? ""}`.trim());
    router.push(nextPath);
    router.refresh();
  }

  async function onReset(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const result = await apiRequest<{ error?: string; message?: string }>(
      "/api/auth/password-reset",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email") }),
      },
    );
    setLoading(false);

    if (result.networkError) {
      const message = "Netwerkfout — probeer opnieuw";
      setError(message);
      toast.error(message);
      return;
    }
    if (!result.ok) {
      const message = result.data.error || "Aanvraag mislukt";
      setError(message);
      toast.error(message);
      return;
    }
    toast.success(
      result.data.message ||
        "Aanvraag ontvangen. Een admin moet de reset goedkeuren.",
    );
    setMode("login");
  }

  if (mode === "reset") {
    return (
      <form onSubmit={onReset} className="mt-6 space-y-4">
        <p className="text-sm text-muted-foreground">
          Vraag een reset aan. Een admin keurt goed en zet een nieuw wachtwoord —
          er wordt niets automatisch gemaild.
        </p>
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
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
          onClick={() => {
            setError(null);
            setMode("login");
          }}
        >
          Terug naar inloggen
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onLogin} className="mt-6 space-y-4">
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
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
        onClick={() => {
          setError(null);
          setMode("reset");
        }}
      >
        Wachtwoord vergeten?
      </button>
    </form>
  );
}
