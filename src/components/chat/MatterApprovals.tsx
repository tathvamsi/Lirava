"use client";

import { useEffect, useState } from "react";
import { answerCheckpoint, getMatterFile } from "@/app/actions";
import { Checkpoint } from "@/components/matters/CaseFile";
import type { MatterEvent } from "@/lib/types";

/**
 * What counsel is waiting on for this matter, shown in the matter's chat so the lawyer can approve right where they work
 * instead of going back to the matter page. It is the same card, and the same saved answer, as on the matter page.
 */
export default function MatterApprovals({ matterId }: { matterId: string | null }) {
  const [events, setEvents] = useState<MatterEvent[]>([]);

  // Counsel prepares drafts while the lawyer chats, so look again every few seconds and whenever the tab comes back.
  useEffect(() => {
    if (!matterId) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void getMatterFile(matterId)
        .then((file) => {
          if (active && file) setEvents(file.events);
        })
        .catch(() => undefined);
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [matterId]);

  if (!matterId) return null;
  const open = events.filter((e) => e.type === "checkpoint" && e.status === "open");
  if (open.length === 0) return null;

  async function answer(eventId: string, resolution: "approved" | "changes", note: string): Promise<string | null> {
    try {
      setEvents(await answerCheckpoint(matterId as string, eventId, resolution, note));
      return null;
    } catch {
      return "We could not save that. Please try again.";
    }
  }

  return (
    <section aria-label="Counsel is waiting for you" className="mb-3 max-h-[46vh] space-y-2 overflow-y-auto">
      <p className="flex items-center gap-2 px-1 text-[12.5px] font-medium text-foreground/80">
        <span className="live-dot size-1.5 rounded-[999px] bg-brand text-brand" aria-hidden="true" />
        Counsel needs your approval
      </p>
      {open.map((event) => (
        <Checkpoint key={event.id} event={event} chatHref={null} onAnswer={answer} />
      ))}
    </section>
  );
}
