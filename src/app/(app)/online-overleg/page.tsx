import Link from "next/link";
import { PageIntro } from "@/components/hint";
import { OnlineMeetingGuide } from "@/components/online-meeting-guide";
import { Button } from "@/components/ui/button";
import { formatAmsterdamDateTime } from "@/lib/format";
import { listOnlineMeetings } from "@/lib/queries";

export default async function OnlineMeetingsPage() {
  const meetings = await listOnlineMeetings();

  return (
    <div className="max-w-3xl">
      <PageIntro
        title="Online overleg"
        description="Hier staan de vastgezette groepsoverleggen. Log in met je eigen account. Vanuit deze pagina open je het gesprek, tenzij een admin een andere link heeft gekozen."
      />
      <OnlineMeetingGuide />
      {meetings.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Er staat nog geen online overleg gepland.
        </p>
      ) : (
        <ul className="space-y-3">
          {meetings.map((meeting) => (
            <li
              key={meeting.proposal_id}
              className="rounded-2xl border bg-card/90 p-5 shadow-sm"
            >
              <h2 className="font-heading text-lg font-semibold">{meeting.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatAmsterdamDateTime(meeting.starts_at)} (Amsterdamse tijd)
              </p>
              <p className="mt-2 text-sm">
                {meeting.call_mode === "external"
                  ? "Dit gesprek gebruikt een andere link."
                  : "Dit gesprek open je vanuit het portaal."}
              </p>
              <Button asChild variant="link" className="mt-2 h-auto px-0">
                <Link href={`/online-overleg/${meeting.proposal_id}`}>
                  Open overleg →
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
