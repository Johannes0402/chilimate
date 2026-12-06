"use client";

import { apiFetch, readApiJson } from "@/lib/api-fetch";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function UserForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState<"admin" | "member">("member");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setLoading(true);
    try {
      const res = await apiFetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          password: form.get("password"),
          role,
        }),
      });
      const data = await readApiJson<{ error?: string }>(res);
      if (!res.ok) {
        toast.error(data.error || "Mislukt");
        return;
      }
      toast.success("Gebruiker aangemaakt");
      formEl.reset();
    } catch {
      toast.error("Netwerkfout");
      return;
    } finally {
      setLoading(false);
    }
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="max-w-lg space-y-3 rounded-2xl border bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-lg font-semibold">Gebruiker toevoegen</h2>
      <Hint>Deel wachtwoord veilig buiten deze chat. Rol “Lid” is genoeg voor de meeste investeerders.</Hint>
      <div className="space-y-2">
        <Label htmlFor="name">Naam</Label>
        <Input id="name" name="name" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Tijdelijk wachtwoord</Label>
        <Input id="password" name="password" type="password" minLength={8} required />
      </div>
      <div className="space-y-2">
        <Label>Rol</Label>
        <Select value={role} onValueChange={(v) => setRole(v as "admin" | "member")}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="member">Lid</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? "Bezig…" : "Aanmaken"}
      </Button>
    </form>
  );
}
