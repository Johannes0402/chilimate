"use client";

import { apiRequest } from "@/lib/api-fetch";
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
import { formatDate, formatDateTime, formatLastSeen } from "@/lib/format";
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
  const [newPasswords, setNewPasswords] = useState<Record<string, string>>({});
  const [pwOpen, setPwOpen] = useState<Record<string, boolean>>({});
  const [actionsOpen, setActionsOpen] = useState<Record<string, boolean>>({});

  async function patchUser(
    id: string,
    body: Record<string, unknown>,
    successMessage = "Bijgewerkt",
  ) {
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return false;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return false;
    }
    toast.success(successMessage);
    router.refresh();
    return true;
  }

  async function removeUser(id: string) {
    if (!confirm("Gebruiker permanent verwijderen?")) return;
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/users/${id}`, {
      method: "DELETE",
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success("Verwijderd");
    router.refresh();
  }

  async function setUserPassword(id: string) {
    const password = (newPasswords[id] ?? "").trim();
    if (password.length < 8) {
      toast.error("Wachtwoord minstens 8 tekens");
      return;
    }
    if (
      !confirm(
        "Nieuw wachtwoord zetten voor deze gebruiker? Deel het veilig buiten de app.",
      )
    ) {
      return;
    }
    const ok = await patchUser(id, { password }, "Wachtwoord gezet");
    if (!ok) return;
    setNewPasswords((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setPwOpen((prev) => ({ ...prev, [id]: false }));
  }

  async function handleReset(
    id: string,
    action: "approve" | "reject",
    password?: string,
  ) {
    setBusy(id);
    const result = await apiRequest<{ error?: string }>(`/api/password-resets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, password }),
    });
    setBusy(null);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success(action === "approve" ? "Reset goedgekeurd" : "Reset afgewezen");
    setPasswords((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    router.refresh();
  }

  function statusLabel(u: AppUser, locked: boolean) {
    if (!u.active) return "Uitgeschakeld";
    if (locked) return "Login-cooldown (admin kan resetten)";
    return "Actief";
  }

  function UserActions({
    u,
    locked,
    stacked,
  }: {
    u: AppUser;
    locked: boolean;
    stacked?: boolean;
  }) {
    const btnClass = stacked ? "h-11 w-full justify-center" : undefined;
    return (
      <div className="flex flex-col gap-2">
        <div className={stacked ? "grid gap-2" : "flex flex-wrap gap-2"}>
          {locked ? (
            <Button
              size={stacked ? "default" : "sm"}
              className={btnClass}
              variant="outline"
              disabled={busy === u.id}
              onClick={() => patchUser(u.id, { unlock: true })}
            >
              Vrijgeven
            </Button>
          ) : null}
          {u.id !== currentUserId ? (
            <Button
              size={stacked ? "default" : "sm"}
              className={btnClass}
              variant="outline"
              disabled={busy === u.id}
              onClick={() =>
                setPwOpen((prev) => ({
                  ...prev,
                  [u.id]: !prev[u.id],
                }))
              }
            >
              Nieuw wachtwoord
            </Button>
          ) : null}
          <Button
            size={stacked ? "default" : "sm"}
            className={btnClass}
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
            size={stacked ? "default" : "sm"}
            className={btnClass}
            variant="outline"
            disabled={busy === u.id || u.id === currentUserId}
            onClick={() => patchUser(u.id, { active: !u.active })}
          >
            {u.active ? "Uitschakelen" : "Activeren"}
          </Button>
          <Button
            size={stacked ? "default" : "sm"}
            className={btnClass}
            variant="destructive"
            disabled={busy === u.id || u.id === currentUserId}
            onClick={() => removeUser(u.id)}
          >
            Verwijderen
          </Button>
        </div>
        {u.id !== currentUserId && pwOpen[u.id] ? (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-2 sm:flex-row sm:items-center">
            <Input
              type="text"
              className="h-11 text-base md:h-8 md:text-sm"
              autoComplete="new-password"
              placeholder="Nieuw tijdelijk wachtwoord (min. 8)"
              value={newPasswords[u.id] ?? ""}
              onChange={(e) =>
                setNewPasswords((prev) => ({
                  ...prev,
                  [u.id]: e.target.value,
                }))
              }
            />
            <Button
              size={stacked ? "default" : "sm"}
              className={stacked ? "h-11" : undefined}
              disabled={busy === u.id}
              onClick={() => setUserPassword(u.id)}
            >
              Opslaan
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {resets.length > 0 ? (
        <div className="rounded-2xl border border-[var(--sunset)]/40 bg-card/90 p-4 shadow-sm sm:p-5">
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
                    className="mt-2 h-11 text-base md:h-8 md:text-sm"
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
                <div className="grid grid-cols-2 gap-2 md:flex">
                  <Button
                    className="h-11 md:h-9"
                    disabled={busy === r.id}
                    onClick={() => handleReset(r.id, "approve", passwords[r.id])}
                  >
                    Goedkeuren
                  </Button>
                  <Button
                    className="h-11 md:h-9"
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

      {/* Mobile user cards */}
      <div className="space-y-3 md:hidden">
        {users.map((u) => {
          const locked = Boolean(u.locked_at) || u.failed_login_count > 0;
          const open = Boolean(actionsOpen[u.id]);
          return (
            <article key={u.id} className="rounded-2xl border bg-card/90 p-4 shadow-sm">
              <p className="font-medium">{u.name}</p>
              <p className="text-sm text-muted-foreground">{u.email}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                {u.role === "admin" ? "Admin" : "Lid"} · {statusLabel(u, locked)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground" title={formatDateTime(u.last_seen_at)}>
                Laatst gezien: {formatLastSeen(u.last_seen_at)}
              </p>
              <Button
                className="mt-3 h-11 w-full"
                variant="outline"
                onClick={() =>
                  setActionsOpen((prev) => ({ ...prev, [u.id]: !prev[u.id] }))
                }
              >
                {open ? "Acties verbergen" : "Acties tonen"}
              </Button>
              {open ? (
                <div className="mt-3">
                  <UserActions u={u} locked={locked} stacked />
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden rounded-2xl border bg-card/90 p-5 shadow-sm md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Laatst gezien</TableHead>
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
                  <TableCell>{statusLabel(u, locked)}</TableCell>
                  <TableCell>
                    <span title={formatDateTime(u.last_seen_at)}>
                      {formatLastSeen(u.last_seen_at)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <UserActions u={u} locked={locked} />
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
