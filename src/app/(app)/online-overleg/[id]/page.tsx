import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  COMMUNITY_OVERLEG_PROPOSAL_ID,
  HOUSING_PROPOSAL_ID,
} from "@/lib/meeting-correction";
import { OnlineMeetingAdminForm } from "@/components/online-meeting-admin-form";
import { OnlineMeetingCall } from "@/components/online-meeting-call";
import { OnlineMeetingGuide } from "@/components/online-meeting-guide";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { formatAmsterdamDateTime } from "@/lib/format";
import { getOnlineMeeting } from "@/lib/queries";

export default async function OnlineMeetingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await getSessionUser();
  const meeting = await getOnlineMeeting(id);
  if (!meeting && id === HOUSING_PROPOSAL_ID) {
    redirect(`/online-overleg/${COMMUNITY_OVERLEG_PROPOSAL_ID}`);
  }
  if (!meeting) notFound();

  return (
    <div className="max-w-4xl">
      <Button asChild variant="ghost" className="mb-4 px-0">
        <Link href="/online-overleg">← Alle online overleggen</Link>
      </Button>
      <h1 className="font-heading text-3xl font-semibold">{meeting.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {formatAmsterdamDateTime(meeting.starts_at)} (Amsterdamse tijd)
      </p>
      <p className="mt-3 text-sm">
        <Link
          href={`/voorstellen/${meeting.proposal_id}`}
          className="underline underline-offset-2"
        >
          Bekijk het voorstel
        </Link>
      </p>
      <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <OnlineMeetingCall
          callMode={meeting.call_mode}
          roomName={meeting.room_name}
          externalUrl={meeting.external_url}
        />
      </section>
      {meeting.call_mode === "portal" ? <OnlineMeetingGuide compact /> : null}
      {user?.role === "admin" ? (
        <OnlineMeetingAdminForm
          proposalId={meeting.proposal_id}
          initialMode={meeting.call_mode}
          initialUrl={meeting.external_url}
        />
      ) : null}
    </div>
  );
}
