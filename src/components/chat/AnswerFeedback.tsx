"use client";

import { useState } from "react";
import { setAnswerFeedback } from "@/lib/store";
import type { AnswerFeedback } from "@/lib/types";

/** Why an answer was not good. The ids are the ones the API accepts. */
export const FEEDBACK_REASONS = [
  { id: "wrong-law", label: "Wrong or outdated law" },
  { id: "citation", label: "Wrong or missing citation" },
  { id: "ignored-papers", label: "Did not use my documents" },
  { id: "incomplete", label: "Incomplete answer" },
  { id: "unclear", label: "Hard to follow" },
  { id: "other", label: "Something else" },
] as const;

type Save = { rating: "up" | "down" | null; reason?: string | null; comment?: string; shareContext?: boolean };

async function save(conversationId: string, messageId: string, body: Save): Promise<boolean> {
  try {
    const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Thumbs up / down on one answer. A thumbs up is saved at once; a thumbs down is saved at once too, and then offers a short
 * form for the reason and a comment. Pressing the same thumb again takes the vote back. A vote that cannot be saved is undone
 * on screen and says so, so the lawyer never believes feedback was sent when it was not.
 */
export function useAnswerFeedback(messageId: string, conversationId: string | null | undefined, current: AnswerFeedback | null | undefined) {
  const [formOpen, setFormOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rating = current?.rating ?? null;

  const vote = async (next: "up" | "down") => {
    if (!conversationId) return;
    setError(null);
    setThanks(false);
    const previous = current ?? null;
    if (rating === next) {
      setAnswerFeedback(messageId, null);
      setFormOpen(false);
      if (!(await save(conversationId, messageId, { rating: null }))) {
        setAnswerFeedback(messageId, previous);
        setError("Could not remove your feedback. Please try again.");
      }
      return;
    }
    setAnswerFeedback(messageId, { rating: next });
    setFormOpen(next === "down");
    if (await save(conversationId, messageId, { rating: next })) {
      setThanks(next === "up");
    } else {
      setAnswerFeedback(messageId, previous);
      setFormOpen(false);
      setError("Could not save your feedback. Please try again.");
    }
  };

  const send = async (details: { reason: string | null; comment: string; shareContext: boolean }): Promise<boolean> => {
    if (!conversationId) return false;
    setError(null);
    const ok = await save(conversationId, messageId, { rating: "down", ...details });
    if (!ok) {
      setError("Could not send your feedback. Please try again.");
      return false;
    }
    setAnswerFeedback(messageId, { rating: "down", ...details });
    setFormOpen(false);
    setThanks(true);
    return true;
  };

  return { rating, formOpen, thanks, error, vote, send, closeForm: () => setFormOpen(false), canRate: Boolean(conversationId) };
}

/** What went wrong with this answer: a reason, an optional comment, and an unticked box to share the chat with the team. */
export function FeedbackForm({ onSend, onSkip }: { onSend: (d: { reason: string | null; comment: string; shareContext: boolean }) => Promise<boolean>; onSkip: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form
      aria-label="Tell us what went wrong"
      className="surface mt-2 max-w-[560px] space-y-3 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSend({ reason, comment: comment.trim(), shareContext: share });
        setBusy(false);
      }}
    >
      <p className="text-[13.5px] font-medium text-foreground">What went wrong?</p>
      <div role="group" aria-label="Reason" className="flex flex-wrap gap-1.5">
        {FEEDBACK_REASONS.map((r) => (
          <button
            key={r.id}
            type="button"
            aria-pressed={reason === r.id}
            onClick={() => setReason(reason === r.id ? null : r.id)}
            className={`rounded-[999px] border px-3 py-1 text-[12.5px] ${reason === r.id ? "border-foreground bg-highlight text-foreground" : "border-border text-foreground/75 hover:text-foreground"}`}
          >
            {r.label}
          </button>
        ))}
      </div>
      <textarea
        className="field min-h-[72px] w-full resize-y text-[13.5px]"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={1000}
        placeholder="Tell us more (optional). What should it have said?"
        aria-label="Your comment"
      />
      <label className="flex items-start gap-2 text-[12.5px] text-foreground/75">
        <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5" />
        <span>Also share this question and answer with the Lirava team, so they can fix it. Leave unticked to keep your chat private.</span>
      </label>
      <p className="text-[12px] text-muted">Your reason and comment are sent to the Lirava team.</p>
      <div className="flex items-center gap-2">
        <button type="submit" disabled={busy} className="btn-primary h-9 px-4 text-[13px] disabled:opacity-60">{busy ? "Sending…" : "Send feedback"}</button>
        <button type="button" onClick={onSkip} disabled={busy} className="btn-quiet h-9 px-3 text-[13px]">Skip</button>
      </div>
    </form>
  );
}
