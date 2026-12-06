"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import type { AppUser, PasswordResetRequest } from "@/lib/types";

export function UsersAdmin({
  users,
  resets,
  currentUserId,
}: {
  users: AppUser[];
  resets: Array<PasswordResetRequest & { name: string }>;
  currentUserId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [passwords, setPasswords] = useState<Record<string, string>>({});

  async function patchUser(id: string, body: Record<string, unknown>) {
    setBusy(id);
    try {
      const res = await apiFetch(`/api/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success("Bijgewerkt");
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setBusy(null);
    }
    router.refresh();
  }

  async function removeUser(id: string) {
    if (!confirm("Gebruiker permanent verwijderen?")) return;
    setBusy(id);
    try {
      const res = await apiFetch(`/api/users/${id}`, { method: "DELETE" });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success("Verwijderd");
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setBusy(null);
    }
    router.refresh();
  }

  async function handleReset(
    id: string,
    action: "approve" | "reject",
    password?: string,
  ) {
    setBusy(id);
    try {
      const res = await apiFetch(`/api/password-resets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, password }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success(action === "approve" ? "Reset goedgekeurd" : "Reset afgewezen");
      setPasswords((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setBusy(null);
    }
    router.refresh();
  }

  return (
    <div className="space-y-8">
      {resets.length > 0 ? (
        <div className="rounded-2xl border border-[var(--sunset)]/40 bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-lg font-semibold">
            Wachtwoord-resets ({resets.length})
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Keur goed met een nieuw tijdelijk wachtwoord, of wijs af. Deel het
            wachtwoord veilig buiten de app.
          </p>
          <div className="mt-4 space-y-4">
            {resets.map((r) => (
              <div
                key={r.id}
                className="flex flex-col gap-3 rounded-xl border p-3 md:flex-row md:items-end"
              >
                <div className="flex-1">
                  <p className="font-medium">
                    {r.name} · {r.email}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Aangevraagd {formatDate(r.created_at)}
                  </p>
                  <Input
                    className="mt-2"
                    type="password"
                    placeholder="Nieuw tijdelijk wachtwoord (min. 8)"
                    value={passwords[r.id] ?? ""}
                    onChange={(e) =>
                      setPasswords((prev) => ({
                        ...prev,
                        [r.id]: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    disabled={busy === r.id}
                    onClick={() =>
                      handleReset(r.id, "approve", passwords[r.id])
                    }
                  >
                    Goedkeuren
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy === r.id}
                    onClick={() => handleReset(r.id, "reject")}
                  >
                    Afwijzen
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Acties</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const locked = Boolean(u.locked_at) || u.failed_login_count > 0;
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>{u.role === "admin" ? "Admin" : "Lid"}</TableCell>
                  <TableCell>
                    {!u.active
                      ? "Uitgeschakeld"
                      : locked
                        ? "Login-cooldown (admin kan resetten)"
                        : "Actief"}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {locked ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy === u.id}
                          onClick={() => patchUser(u.id, { unlock: true })}
                        >
                          Vrijgeven
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === u.id || u.id === currentUserId}
                        onClick={() =>
                          patchUser(u.id, {
                            role: u.role === "admin" ? "member" : "admin",
                          })
                        }
                      >
                        {u.role === "admin" ? "Maak lid" : "Maak admin"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy === u.id || u.id === currentUserId}
                        onClick={() =>
                          patchUser(u.id, { active: !u.active })
                        }
                      >
                        {u.active ? "Uitschakelen" : "Activeren"}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy === u.id || u.id === currentUserId}
                        onClick={() => removeUser(u.id)}
                      >
                        Verwijderen
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
