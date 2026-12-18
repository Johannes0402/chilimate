"use client";

import { apiRequest } from "@/lib/api-fetch";
import { formatAmsterdamDateTime } from "@/lib/format";
import { prepareVaultFile } from "@/lib/prepare-vault-file";
import type { VaultDocument, VaultKind } from "@/lib/vault-types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const KIND_LABEL: Record<VaultKind, string> = {
  tekening: "Tekening",
  aankoop: "Aankoop",
  overig: "Overig",
};

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 }).format(bytes / 1024)} KB`;
  }
  return `${new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`;
}

export function VaultPanel({
  isAdmin,
  configured,
  unlocked,
  documents,
}: {
  isAdmin: boolean;
  configured: boolean;
  unlocked: boolean;
  documents: VaultDocument[];
}) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function unlock(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await apiRequest<{ error?: string }>("/api/vault/unlock", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Kluis openen mislukt.");
      return;
    }
    setPassword("");
    router.refresh();
  }

  if (!configured) {
    return (
      <div className="space-y-4">
        <p className="rounded-2xl border bg-card/90 p-5 text-sm">
          De kluis is nog niet ingesteld.
        </p>
        {isAdmin ? <PasswordForm mode="set" /> : null}
      </div>
    );
  }

  if (!unlocked) {
    return (
      <form
        onSubmit={unlock}
        className="max-w-md space-y-4 rounded-2xl border bg-card/90 p-5 shadow-sm"
      >
        <div>
          <h2 className="font-heading text-xl font-semibold">Kluis op slot</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Vul het gedeelde kluiswachtwoord in, niet je persoonlijke
            inlogwachtwoord. Heb je het kluiswachtwoord nog niet, vraag het dan
            aan Johannes. Na een goed wachtwoord blijft de kluis 30 minuten open.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="vault-password">Gedeeld kluiswachtwoord</Label>
          <Input
            id="vault-password"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy || password.length === 0}>
          {busy ? "Bezig…" : "Kluis openen"}
        </Button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      {isAdmin ? <UploadForm /> : null}
      <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Documenten</h2>
        {documents.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            De kluis is leeg. Er staan nog geen documenten in.
          </p>
        ) : (
          <ul className="mt-4 divide-y">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{doc.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {KIND_LABEL[doc.kind] ?? doc.kind} · {doc.filename} ·{" "}
                    {formatSize(doc.size_bytes)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {doc.uploaded_by_name ?? "Onbekend"} ·{" "}
                    {formatAmsterdamDateTime(doc.created_at)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button asChild variant="outline">
                    <a href={`/api/vault/documents/${doc.id}`} target="_blank" rel="noreferrer">
                      Openen
                    </a>
                  </Button>
                  {isAdmin ? <DeleteButton id={doc.id} title={doc.title} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {isAdmin ? <PasswordForm mode="change" /> : null}
    </div>
  );
}

function UploadForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<VaultKind>("tekening");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Kies een PDF of foto.");
      toast.error("Kies een PDF of foto.");
      return;
    }
    setError("");
    setBusy(true);
    setStatus("Bestand controleren…");
    let prepared: File;
    try {
      prepared = await prepareVaultFile(file);
    } catch (prepareError) {
      const message =
        prepareError instanceof Error
          ? prepareError.message
          : "Bestand verwerken mislukt.";
      setBusy(false);
      setStatus("");
      setError(message);
      toast.error(message);
      return;
    }
    if (prepared.size !== file.size || prepared.type !== file.type) {
      setStatus(
        `Verkleind van ${formatSize(file.size)} naar ${formatSize(prepared.size)}.`,
      );
    } else {
      setStatus("Bestand blijft ongewijzigd.");
    }
    const form = new FormData();
    form.set("title", title);
    form.set("kind", kind);
    form.set("file", prepared);
    const result = await apiRequest<{ error?: string }>("/api/vault/documents", {
      method: "POST",
      body: form,
    });
    setBusy(false);
    setStatus("");
    if (!result.ok) {
      const message = result.data.error || "Uploaden mislukt.";
      setError(message);
      toast.error(message);
      return;
    }
    setTitle("");
    setFile(null);
    setFileKey((key) => key + 1);
    toast.success("Document opgeslagen.");
    router.refresh();
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-2xl border bg-card/90 p-5 shadow-sm"
    >
      <h2 className="font-heading text-xl font-semibold">Document toevoegen</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vault-title">Titel</Label>
          <Input
            id="vault-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vault-kind">Soort</Label>
          <select
            id="vault-kind"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            value={kind}
            onChange={(e) => setKind(e.target.value as VaultKind)}
          >
            <option value="tekening">Tekening</option>
            <option value="aankoop">Aankoop</option>
            <option value="overig">Overig</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="vault-file">Bestand</Label>
        <Input
          key={fileKey}
          id="vault-file"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "vault-file-error" : "vault-file-help"}
          onChange={(e) => {
            setError("");
            setFile(e.target.files?.[0] ?? null);
          }}
        />
        <p id="vault-file-help" className="text-sm text-muted-foreground">
          PDF maximaal 4 MB. Foto maximaal 25 MB; boven 4 MB wordt de foto
          verkleind. JPG, PNG, WEBP en HEIC zijn toegestaan.
          {file ? ` Gekozen: ${file.name} (${formatSize(file.size)}).` : ""}
        </p>
        {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
        {error ? (
          <p id="vault-file-error" className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={busy || !title.trim() || !file}>
        {busy ? "Bezig…" : "Opslaan in de kluis"}
      </Button>
    </form>
  );
}

function DeleteButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(`“${title}” uit de kluis verwijderen?`)) return;
    setBusy(true);
    const result = await apiRequest<{ error?: string }>(
      `/api/vault/documents/${id}`,
      { method: "DELETE" },
    );
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Verwijderen mislukt.");
      return;
    }
    toast.success("Document verwijderd.");
    router.refresh();
  }

  return (
    <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
      Verwijderen
    </Button>
  );
}

function PasswordForm({ mode }: { mode: "set" | "change" }) {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      toast.error("Kies een kluiswachtwoord van minstens 8 tekens.");
      return;
    }
    setBusy(true);
    const result = await apiRequest<{ error?: string }>("/api/vault/password", {
      method: "POST",
      body: JSON.stringify({
        password,
        current_password: mode === "change" ? current : undefined,
      }),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.data.error || "Wachtwoord opslaan mislukt.");
      return;
    }
    setCurrent("");
    setPassword("");
    toast.success(
      mode === "set" ? "Kluiswachtwoord ingesteld." : "Kluiswachtwoord gewijzigd.",
    );
    router.refresh();
  }

  return (
    <form
      onSubmit={submit}
      className="max-w-md space-y-4 rounded-2xl border bg-card/90 p-5 shadow-sm"
    >
      <div>
        <h2 className="font-heading text-xl font-semibold">
          {mode === "set" ? "Kluiswachtwoord instellen" : "Kluiswachtwoord wijzigen"}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Leden gebruiken dit ene wachtwoord om de kluis te openen.
        </p>
      </div>
      {mode === "change" ? (
        <div className="space-y-2">
          <Label htmlFor="vault-current">Huidig kluiswachtwoord</Label>
          <Input
            id="vault-current"
            type="password"
            autoComplete="off"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="vault-new">
          {mode === "set" ? "Kluiswachtwoord" : "Nieuw kluiswachtwoord"}
        </Label>
        <Input
          id="vault-new"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" disabled={busy}>
        {busy ? "Bezig…" : mode === "set" ? "Instellen" : "Wijzigen"}
      </Button>
    </form>
  );
}
