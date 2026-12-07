"use client";

import { useState } from "react";
import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { Button } from "@/components/ui/button";

export function DataMigrate() {
  const [busy, setBusy] = useState<"export" | "import" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onExport() {
    setBusy("export");
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch("/api/admin/data-export");
      if (!res.ok) {
        const data = await readApiJson<{ error?: string }>(res);
        throw new Error(data.error || `Export mislukt (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `chilimate-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setMessage("Export gedownload. Importeer dit bestand op de nieuwe live site.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export mislukt.");
    } finally {
      setBusy(null);
    }
  }

  async function onImport(file: File | null) {
    if (!file) return;
    setBusy("import");
    setMessage(null);
    setError(null);
    try {
      const text = await file.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error("Dit is geen geldig JSON-exportbestand.");
      }
      const res = await apiFetch("/api/admin/data-import", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await readApiJson<{
        error?: string;
        counts?: Record<string, number>;
      }>(res);
      if (!res.ok) {
        throw new Error(data.error || `Import mislukt (${res.status})`);
      }
      const counts = data.counts ?? {};
      const summary = Object.entries(counts)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => `${k}: ${n}`)
        .join(", ");
      setMessage(
        summary
          ? `Import gelukt. Overgezet: ${summary}.`
          : "Import gelukt (lege dataset).",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import mislukt.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-10 space-y-4 rounded-xl border border-border/70 bg-[color-mix(in_oklab,var(--background)_92%,var(--canopy)_8%)] p-5">
      <div>
        <h2 className="font-heading text-lg font-semibold text-[var(--canopy)]">
          Data migreren
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Exporteer alle gebruikers, investeerders, kasboek, bijdragen,
          vergaderingen en bonnen vanuit deze omgeving. Importeer het bestand
          daarna op de nieuwe live site. Import overschrijft de bestaande data
          daar volledig.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={onExport}
          disabled={busy !== null}
        >
          {busy === "export" ? "Exporteren…" : "Exporteer backup"}
        </Button>

        <label className="inline-flex">
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            disabled={busy !== null}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              e.target.value = "";
              void onImport(file);
            }}
          />
          <Button type="button" variant="outline" disabled={busy !== null} asChild>
            <span className="cursor-pointer">
              {busy === "import" ? "Importeren…" : "Importeer backup"}
            </span>
          </Button>
        </label>
      </div>

      {message ? (
        <p className="text-sm text-[var(--canopy)]">{message}</p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
