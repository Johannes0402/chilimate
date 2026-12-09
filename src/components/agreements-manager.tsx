"use client";

import { apiRequest } from "@/lib/api-fetch";
import { formatDate } from "@/lib/format";
import type { CommunityAgreement, SessionUser } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function AgreementsManager({
  user,
  agreements,
}: {
  user: SessionUser;
  agreements: CommunityAgreement[];
}) {
  const router = useRouter();
  const isAdmin = user.role === "admin";
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editSort, setEditSort] = useState("10");
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");

  function startEdit(a: CommunityAgreement) {
    setEditingId(a.id);
    setEditTitle(a.title);
    setEditBody(a.body);
    setEditSort(String(a.sort_order));
  }

  async function createAgreement(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setBusy("new");
    const result = await apiRequest<{ error?: string }>("/api/agreements", {
      method: "POST",
      body: JSON.stringify({ title: newTitle, body: newBody }),
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Opslaan mislukt");
      return;
    }
    toast.success("Afspraak toegevoegd");
    setNewTitle("");
    setNewBody("");
    router.refresh();
  }

  async function saveEdit(id: string) {
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/agreements/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: editTitle,
        body: editBody,
        sort_order: Number(editSort),
      }),
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Bijwerken mislukt");
      return;
    }
    toast.success("Afspraak bijgewerkt");
    setEditingId(null);
    router.refresh();
  }

  async function setActive(id: string, active: boolean) {
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/agreements/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.data.error || "Bijwerken mislukt");
      return;
    }
    toast.success(active ? "Afspraak weer zichtbaar" : "Afspraak verborgen");
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm("Deze afspraak definitief verwijderen?")) return;
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/agreements/${id}`, {
      method: "DELETE",
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.data.error || "Verwijderen mislukt");
      return;
    }
    toast.success("Afspraak verwijderd");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        {agreements.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen afspraken vastgelegd.</p>
        ) : (
          agreements.map((a) => (
            <article
              key={a.id}
              className={`rounded-2xl border bg-card/90 p-5 shadow-sm ${
                a.active ? "" : "opacity-70"
              }`}
            >
              {editingId === a.id ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <Label htmlFor={`title-${a.id}`}>Titel</Label>
                    <Input
                      id={`title-${a.id}`}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={`body-${a.id}`}>Tekst</Label>
                    <Textarea
                      id={`body-${a.id}`}
                      rows={5}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2 max-w-[12rem]">
                    <Label htmlFor={`sort-${a.id}`}>Volgorde</Label>
                    <Input
                      id={`sort-${a.id}`}
                      type="number"
                      value={editSort}
                      onChange={(e) => setEditSort(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      disabled={busy === a.id}
                      onClick={() => saveEdit(a.id)}
                    >
                      Opslaan
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingId(null)}
                    >
                      Annuleren
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-heading text-lg font-semibold">{a.title}</h2>
                      {!a.active ? (
                        <Badge variant="outline" className="mt-2">
                          Verborgen
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Bijgewerkt {formatDate(a.updated_at)}
                    </p>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {a.body}
                  </p>
                  {isAdmin ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === a.id}
                        onClick={() => startEdit(a)}
                      >
                        Aanpassen
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === a.id}
                        onClick={() => setActive(a.id, !a.active)}
                      >
                        {a.active ? "Verbergen" : "Tonen"}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy === a.id}
                        onClick={() => remove(a.id)}
                      >
                        Verwijderen
                      </Button>
                    </div>
                  ) : null}
                </>
              )}
            </article>
          ))
        )}
      </section>

      {isAdmin ? (
        <form
          onSubmit={createAgreement}
          className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3"
        >
          <h2 className="font-heading text-lg font-semibold">Nieuwe afspraak</h2>
          <Hint>
            Leg hier vast wat de cirkel samen besluit. Iedereen ziet dit; alleen admins
            kunnen wijzigen.
          </Hint>
          <div className="space-y-2">
            <Label htmlFor="new-title">Titel</Label>
            <Input
              id="new-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
              placeholder="Korte titel…"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-body">Tekst</Label>
            <Textarea
              id="new-body"
              rows={4}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Wat hebben we afgesproken?"
            />
          </div>
          <Button type="submit" disabled={busy === "new" || !newTitle.trim()}>
            {busy === "new" ? "Bezig…" : "Vastleggen"}
          </Button>
        </form>
      ) : (
        <Hint>Alleen admins kunnen nieuwe afspraken toevoegen of bestaande wijzigen.</Hint>
      )}
    </div>
  );
}
