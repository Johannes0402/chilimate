"use client";

import { portalMeetingEmbedUrl } from "@/lib/online-meeting";
import { Button } from "@/components/ui/button";

export function OnlineMeetingCall({
  callMode,
  roomName,
  externalUrl,
}: {
  callMode: "portal" | "external";
  roomName: string | null;
  externalUrl: string | null;
}) {
  if (callMode === "external") {
    if (!externalUrl) {
      return (
        <p className="text-sm text-muted-foreground">
          Er is nog geen link ingevuld voor dit gesprek.
        </p>
      );
    }
    return (
      <div className="space-y-3">
        <p className="text-sm leading-relaxed">
          Dit overleg wijkt af van het gesprek in het portaal. Gebruik de link
          die de admin heeft vastgezet.
        </p>
        <Button asChild>
          <a href={externalUrl} target="_blank" rel="noreferrer">
            Open het gesprek
          </a>
        </Button>
      </div>
    );
  }

  if (!roomName) {
    return (
      <p className="text-sm text-muted-foreground">
        Het gesprek in het portaal is nog niet klaargezet.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed">
        Het gesprek staat hieronder. Sta camera en microfoon toe als de browser
        daarom vraagt.
      </p>
      <iframe
        title="Online overleg"
        src={portalMeetingEmbedUrl(roomName)}
        allow="camera; microphone; fullscreen; display-capture; autoplay"
        className="h-[70vh] min-h-[28rem] w-full rounded-xl border bg-black"
      />
    </div>
  );
}
