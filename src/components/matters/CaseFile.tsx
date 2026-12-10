"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, m } from "framer-motion";
import { Check, MessageSquare } from "lucide-react";
import type { MatterEvent } from "@/lib/types";

const EASE = [0.22, 1, 0.36, 1] as const;

/** What needs the lawyer: drafts counsel has prepared and is waiting for them to approve. Nothing else is shown here. */
export default function CaseFile({
  events,
  chatHref,
  onAnswer,
}: {
  events: MatterEvent[];
  chatHref: (conversationId: string) => string | null;
  onAnswer: (eventId: string, resolution: "approved" | "changes", note: string) => Promise<string | null>;
}) {
  const open = events.filter((e) => e.type === "checkpoint" && e.status === "open");
  if (open.length === 0) return null;
  return (
    <section aria-label="Waiting for you" className="mt-10">
      <h2 className="flex items-center gap-2 font-serif text-2xl">
        <span className="live-dot size-2 rounded-[999px] bg-brand text-brand" aria-hidden="true" />
        Counsel needs your approval
      </h2>
      <div className="mt-4 space-y-3">
        {open.map((event) => (
          <Checkpoint key={event.id} event={event} chatHref={chatHref(event.conversationId ?? "")} onAnswer={onAnswer} />
        ))}
      </div>
    </section>
  );
}

export function Checkpoint({ event, chatHref, onAnswer }: { event: MatterEvent; chatHref: string | null; onAnswer: (eventId: string, resolution: "approved" | "changes", note: string) => Promise<string | null> }) {
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"approved" | "changes" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (resolution: "approved" | "changes") => {
    if (resolution === "changes" && !note.trim()) return setError("Say what should change.");
    setBusy(resolution);
    setError(null);
    const failure = await onAnswer(event.id, resolution, note.trim());
    if (failure) {
      setError(failure);
      setBusy(null);
    }
  };

  return (
    <div className="surface border-brand/40 p-5">
      <p className="text-[15px] font-medium text-foreground">{event.title}</p>
      {event.body && <p className="mt-1 text-[13.5px] text-foreground/70">{event.body}</p>}
      {chatHref && (
        <Link href={chatHref} className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-brand-readable hover:underline">
          <MessageSquare className="size-3.5" strokeWidth={1.75} /> Read it in the chat
        </Link>
      )}
      <AnimatePresence initial={false}>
        {asking && (
          <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2, ease: EASE }} className="overflow-hidden">
            <textarea className="field mt-3 min-h-[84px] w-full resize-y" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should counsel change or look at again?" aria-label="What should change" autoFocus />
          </m.div>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-2 text-[13px] text-destructive">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!asking ? (
          <>
            <button type="button" onClick={() => void answer("approved")} disabled={busy !== null} className="btn-primary inline-flex h-9 items-center gap-2 px-4 text-[13px] disabled:opacity-60">
              <Check className="size-4" /> {busy === "approved" ? "Approving…" : "Approve"}
            </button>
            <button type="button" onClick={() => setAsking(true)} disabled={busy !== null} className="btn-secondary h-9 px-4 text-[13px]">Ask for changes</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => void answer("changes")} disabled={busy !== null} className="btn-primary h-9 px-4 text-[13px] disabled:opacity-60">{busy === "changes" ? "Sending…" : "Send to counsel"}</button>
            <button type="button" onClick={() => (setAsking(false), setError(null))} disabled={busy !== null} className="btn-quiet h-9 px-3 text-[13px]">Cancel</button>
          </>
        )}
      </div>
    </div>
  );
}
