"use client";

import { portalMeetingJoinUrl } from "@/lib/online-meeting";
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
          Dit overleg wijkt af van het gesprek via het portaal. Gebruik de link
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
        Het gesprek via het portaal is nog niet klaargezet.
      </p>
    );
  }

  const joinUrl = portalMeetingJoinUrl(roomName);

  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed">
        Open het gesprek in een nieuw venster. Een gesprek dat in het portaal
        zelf wordt ingesloten, stopt na 5 minuten. Wie de kamer start, logt bij
        Jitsi in met Google, GitHub of Facebook. Het gesprek kan tot 95 minuten
        duren.
      </p>
      <Button asChild>
        <a href={joinUrl} target="_blank" rel="noreferrer">
          Open het gesprek
        </a>
      </Button>
    </div>
  );
}
