import Link from "next/link";
import { PageIntro, Hint } from "@/components/hint";
import { MeetingForm } from "@/components/meeting-form";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listMeetings } from "@/lib/queries";

export default async function MeetingsPage() {
  const user = await getSessionUser();
  const meetings = await listMeetings();

  return (
    <div>
      <PageIntro
        title="Vergaderingen"
        description="Verslagen, besluiten en actiepunten — terugvindbaar voor iedereen."
        hint="Klik een verslag open voor de volledige notulen en om actiepunten af te vinken."
      />

      <div className="grid gap-3 md:grid-cols-2">
        {meetings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nog geen vergaderingen.</p>
        ) : (
          meetings.map((m) => (
            <Link
              key={m.id}
              href={`/vergaderingen/${m.id}`}
              className="rounded-2xl border bg-card/90 p-5 shadow-sm transition hover:border-[var(--canopy)]/40"
            >
              <p className="text-xs text-muted-foreground">{formatDate(m.meeting_date)}</p>
              <h2 className="font-heading mt-1 text-lg font-semibold">{m.title}</h2>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                {m.attendees || "Aanwezigen niet genoteerd"}
              </p>
              <Button variant="link" className="mt-2 h-auto px-0">
                Open verslag →
              </Button>
            </Link>
          ))
        )}
      </div>

      {user?.role === "admin" ? (
        <div className="mt-8">
          <MeetingForm />
        </div>
      ) : (
        <div className="mt-6">
          <Hint>
            Nieuwe verslagen worden door admins geplaatst. Actieve leden krijgen
            automatisch een e-mailkopie.
          </Hint>
        </div>
      )}
    </div>
  );
}
