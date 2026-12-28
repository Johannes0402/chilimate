"use client";

import { apiRequest } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type InvestorAccountOption = {
  id: string;
  name: string;
  email: string;
  investorName: string | null;
};

type MemberDraft = {
  key: string;
  mode: "existing" | "new";
  userId: string;
  name: string;
  email: string;
  password: string;
};

function emptyMember(key: string): MemberDraft {
  return {
    key,
    mode: "existing",
    userId: "",
    name: "",
    email: "",
    password: "",
  };
}

export function InvestorForm({ accounts }: { accounts: InvestorAccountOption[] }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<MemberDraft[]>([emptyMember("member-1")]);
  const [nextMember, setNextMember] = useState(2);

  function updateMember(key: string, patch: Partial<MemberDraft>) {
    setMembers((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    const payloadMembers = members.map((member) =>
      member.mode === "existing"
        ? { user_id: member.userId }
        : {
            name: member.name,
            email: member.email,
            password: member.password,
          },
    );
    if (
      payloadMembers.some((member) =>
        "user_id" in member ? !member.user_id : !member.email?.trim(),
      )
    ) {
      toast.error("Kies een account of vul naam en e-mail in.");
      return;
    }
    setLoading(true);
    const result = await apiRequest<{ error?: string }>("/api/investors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: form.get("display_name"),
        target_usd: Number(form.get("target_usd")),
        notes: form.get("notes"),
        contribution_amount: Number(form.get("contribution_amount") || 0),
        contribution_currency: "EUR",
        members: payloadMembers,
      }),
    });
    setLoading(false);

    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Mislukt");
      return;
    }
    toast.success("Investeerder toegevoegd en gekoppeld");
    formEl.reset();
    setMembers([emptyMember("member-1")]);
    setNextMember(2);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="rounded-2xl border bg-card/90 p-5 shadow-sm space-y-3">
      <h2 className="font-heading text-lg font-semibold">Nieuwe investeerder</h2>
      <Hint>
        Gebruik voor een nieuwe unit. Koppel meteen de personen die mogen stemmen,
        met hun naam en e-mailadres. Een koppel deelt één stem. Optioneel meteen
        een eerste storting meenemen.
      </Hint>
      <div className="space-y-2">
        <Label htmlFor="display_name">Naam / unit</Label>
        <Input id="display_name" name="display_name" required className="h-11 text-base md:h-8 md:text-sm" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="target_usd">Target (EUR)</Label>
        <Input id="target_usd" name="target_usd" type="number" defaultValue={11000} required className="h-11 text-base md:h-8 md:text-sm" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="contribution_amount">Eerste inleg (EUR, optioneel)</Label>
        <Input id="contribution_amount" name="contribution_amount" type="number" step="0.01" className="h-11 text-base md:h-8 md:text-sm" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Notitie</Label>
        <Textarea id="notes" name="notes" rows={2} className="text-base md:text-sm" />
      </div>

      <div className="space-y-3 rounded-xl border bg-background/70 p-3">
        <div>
          <p className="text-sm font-medium">Stemrecht</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Kies een account dat al in het portaal staat, of voeg een nieuw
            account toe met naam en e-mail.
          </p>
        </div>
        {members.map((member, index) => {
          const selected = accounts.find((account) => account.id === member.userId);
          return (
            <div key={member.key} className="space-y-2 rounded-lg border px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`member-mode-${member.key}`}>
                  Persoon {index + 1}
                </Label>
                {members.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setMembers((rows) => rows.filter((row) => row.key !== member.key))
                    }
                  >
                    Verwijderen
                  </Button>
                ) : null}
              </div>
              <select
                id={`member-mode-${member.key}`}
                className="h-11 w-full rounded-md border border-input bg-background px-3 text-base md:h-9 md:text-sm"
                value={member.mode === "new" ? "new" : member.userId}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "new") {
                    updateMember(member.key, {
                      mode: "new",
                      userId: "",
                    });
                    return;
                  }
                  updateMember(member.key, {
                    mode: "existing",
                    userId: value,
                    name: "",
                    email: "",
                    password: "",
                  });
                }}
              >
                <option value="">Kies een bestaand account</option>
                {accounts.map((account) => (
                  <option
                    key={account.id}
                    value={account.id}
                    disabled={Boolean(account.investorName)}
                  >
                    {account.name} · {account.email}
                    {account.investorName ? ` (al gekoppeld aan ${account.investorName})` : ""}
                  </option>
                ))}
                <option value="new">Nieuw account</option>
              </select>
              {member.mode === "existing" && selected ? (
                <p className="text-xs text-muted-foreground">
                  {selected.name} · {selected.email}
                </p>
              ) : null}
              {member.mode === "new" ? (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <Label htmlFor={`member-name-${member.key}`}>Naam</Label>
                    <Input
                      id={`member-name-${member.key}`}
                      value={member.name}
                      onChange={(event) =>
                        updateMember(member.key, { name: event.target.value })
                      }
                      required
                      className="h-11 text-base md:h-8 md:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`member-email-${member.key}`}>E-mail</Label>
                    <Input
                      id={`member-email-${member.key}`}
                      type="email"
                      value={member.email}
                      onChange={(event) =>
                        updateMember(member.key, { email: event.target.value })
                      }
                      required
                      className="h-11 text-base md:h-8 md:text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`member-password-${member.key}`}>
                      Tijdelijk wachtwoord
                    </Label>
                    <Input
                      id={`member-password-${member.key}`}
                      type="password"
                      minLength={8}
                      value={member.password}
                      onChange={(event) =>
                        updateMember(member.key, { password: event.target.value })
                      }
                      required
                      className="h-11 text-base md:h-8 md:text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                      Alleen nodig als dit e-mailadres nog geen account heeft.
                      Staat het adres al in het portaal, dan wordt dat account
                      gekoppeld.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full md:h-9"
          onClick={() => {
            setMembers((rows) => [...rows, emptyMember(`member-${nextMember}`)]);
            setNextMember((n) => n + 1);
          }}
          disabled={members.length >= 8}
        >
          Nog een persoon
        </Button>
      </div>

      <Button type="submit" className="h-12 w-full text-base md:h-9 md:w-auto md:text-sm" disabled={loading}>
        {loading ? "Bezig…" : "Toevoegen"}
      </Button>
    </form>
  );
}
