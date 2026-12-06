import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionItemsList } from "@/components/action-items";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { getMeeting } from "@/lib/queries";

function renderSimpleMarkdown(body: string) {
  return body.split("\n").map((line, i) => {
    if (line.startsWith("## ")) {
      return (
        <h3 key={i} className="font-heading mt-5 text-lg font-semibold">
          {line.slice(3)}
        </h3>
      );
    }
    if (line.startsWith("- ")) {
      return (
        <li key={i} className="ml-5 list-disc text-sm leading-relaxed">
          {line.slice(2)}
        </li>
      );
    }
    if (!line.trim()) return <div key={i} className="h-2" />;
    return (
      <p key={i} className="text-sm leading-relaxed text-foreground/90">
        {line}
      </p>
    );
  });
}

export default async function MeetingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { meeting, actions } = await getMeeting(id);
  if (!meeting) notFound();

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" className="mb-4 px-0">
        <Link href="/vergaderingen">← Alle vergaderingen</Link>
      </Button>
      <p className="text-sm text-muted-foreground">{formatDate(meeting.meeting_date)}</p>
      <h1 className="font-heading mt-1 text-3xl font-semibold">{meeting.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Aanwezig: {meeting.attendees || "niet genoteerd"}
      </p>

      <article className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        {renderSimpleMarkdown(meeting.body)}
      </article>

      <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Actiepunten</h2>
        <Hint>Iedereen mag afvinken wanneer iets gedaan is.</Hint>
        <div className="mt-4">
          <ActionItemsList items={actions} />
        </div>
      </section>
    </div>
  );
}
