"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api-fetch";
import { Hint } from "@/components/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateTime } from "@/lib/format";
import type { OutboundEmail } from "@/lib/types";

function kindLabel(kind: OutboundEmail["kind"]) {
  if (kind === "broadcast") return "Alle leden";
  if (kind === "meeting") return "Vergaderverslag";
  if (kind === "proposal") return "Voorstel";
  return "Gericht";
}

export function OutboundEmailsLog({
  emails,
}: {
  emails: OutboundEmail[];
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [resendId, setResendId] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [loading, setLoading] = useState(false);

  async function resend(entry: OutboundEmail) {
    const target = resendEmail.trim().toLowerCase();
    if (!target.includes("@")) {
      toast.error("Vul een geldig e-mailadres in");
      return;
    }
    if (
      !window.confirm(
        `Dit bericht opnieuw sturen naar ${target}?`,
      )
    ) {
      return;
    }
    setLoading(true);
    const result = await apiRequest<{
      error?: string;
      email?: { sent?: number; attempted?: number };
    }>("/api/admin/broadcast-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: entry.subject,
        body: entry.body,
        emails: [target],
      }),
    });
    setLoading(false);
    if (result.networkError) {
      toast.error("Netwerkfout — probeer opnieuw");
      return;
    }
    if (!result.ok) {
      toast.error(result.data.error || "Verzenden mislukt");
      return;
    }
    toast.success(
      `Verstuurd naar ${result.data.email?.sent ?? 0}/${result.data.email?.attempted ?? 1}`,
    );
    setResendId(null);
    setResendEmail("");
    router.refresh();
  }

  if (emails.length === 0) {
    return (
      <section className="mt-8 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">
          Verzonden berichten
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Nog geen verzonden portaal-mails gelogd. Nieuwe broadcasts en
          vergaderverslagen verschijnen hier automatisch.
        </p>
      </section>
    );
  }

  return (
    <section className="mt-8 rounded-2xl border bg-card/90 p-5 shadow-sm">
      <h2 className="font-heading text-lg font-semibold">
        Verzonden berichten
      </h2>
      <Hint>
        Alleen voor admins. Klik op een bericht om de inhoud te tonen. Je kunt
        een eerdere mail opnieuw sturen naar één adres (bijv. een nieuw lid).
      </Hint>

      <ul className="mt-4 space-y-3">
        {emails.map((entry) => {
          const open = openId === entry.id;
          return (
            <li
              key={entry.id}
              className="rounded-xl border border-border/70 bg-background/60"
            >
              <button
                type="button"
                className="flex w-full flex-col gap-1 px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between"
                onClick={() => setOpenId(open ? null : entry.id)}
                aria-expanded={open}
              >
                <div className="min-w-0">
                  <p className="font-medium">{entry.subject}</p>
                  <p className="text-xs text-muted-foreground">
                    {entry.sent_by_name || "Onbekend"} ·{" "}
                    {formatDateTime(entry.created_at)} · {entry.recipient_count}{" "}
                    ontvanger{entry.recipient_count === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{kindLabel(entry.kind)}</Badge>
                  {entry.failed_count > 0 ? (
                    <Badge
                      variant="outline"
                      className="border-[#b42318]/40 text-[#b42318]"
                    >
                      {entry.failed_count} mislukt
                    </Badge>
                  ) : (
                    <Badge className="bg-[var(--canopy)] text-white">
                      {entry.sent_count} ok
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {open ? "inklappen" : "tonen"}
                  </span>
                </div>
              </button>

              {open ? (
                <div className="space-y-3 border-t border-border/60 px-4 py-3">
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground/90">
                    {entry.body || "(geen tekst)"}
                  </pre>
                  {entry.recipients.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Ontvangers:{" "}
                      {entry.recipients
                        .map((r) => (r.name ? `${r.name} <${r.email}>` : r.email))
                        .join(", ")}
                    </p>
                  ) : null}
                  {entry.error ? (
                    <p className="text-xs text-[#b42318]">{entry.error}</p>
                  ) : null}

                  {resendId === entry.id ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        type="email"
                        value={resendEmail}
                        onChange={(e) => setResendEmail(e.target.value)}
                        placeholder="email@voorbeeld.com"
                        className="h-10 sm:max-w-xs"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          disabled={loading}
                          onClick={() => resend(entry)}
                        >
                          {loading ? "Bezig…" : "Verstuur"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setResendId(null);
                            setResendEmail("");
                          }}
                        >
                          Annuleer
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setResendId(entry.id);
                        setResendEmail(
                          entry.kind === "targeted" && entry.recipients[0]
                            ? entry.recipients[0].email
                            : "veertjevander@gmail.com",
                        );
                      }}
                    >
                      Opnieuw sturen naar…
                    </Button>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
