"use client";

import Link from "next/link";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  FolderKanban,
  MessageSquare,
  Plus,
  Trash2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import {
  answerCheckpoint,
  createMatterChat,
  deleteConversation,
  deleteMatterForever,
  setMatterArchived,
  getMatterFile,
  listMatterConversations,
  moveConversationToMatter,
  setConversationFlags,
} from "@/app/actions";
import { getClientMatters, invalidateClientMatters } from "@/lib/client-cache";
import type { Conversation, Matter, MatterEvent } from "@/lib/types";
import CaseFile from "@/components/matters/CaseFile";
import CaseBrain from "@/components/matters/CaseBrain";
import CaseAnalysis from "@/components/matters/CaseAnalysis";
import MatterNextAction from "@/components/matters/MatterNextAction";
import KnowledgePicker from "@/components/knowledge/KnowledgePicker";
import {
  deleteConversationLocally,
  updateConversationFlagsLocally,
  updateConversationMatterLocally,
  useStore,
} from "@/lib/store";

type MatterDocument = { id: string; name: string; status: "ready" | "no_text" | "unsupported" | "failed"; pages: number; unit: "page" | "section"; note: string | null };

function formatMatterDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default function MatterWorkspace({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [matterId, setMatterId] = useState("");
  const [matter, setMatter] = useState<Matter | null>(null);
  const [allMatters, setAllMatters] = useState<Matter[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [creating, setCreating] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [actionError, setActionError] = useState<string | null>(null);
  const router = useRouter();
  const [documents, setDocuments] = useState<MatterDocument[]>([]);
  const firstVakil = useStore((state) => state.vakils[0]);
  const storeConversations = useStore((state) => state.conversations);
  const [events, setEvents] = useState<MatterEvent[]>([]);
  const justCreated = useSearchParams().get("created") === "1";

  // A new matter's papers are still being read into the library for a few seconds: look again until they are there.
  useEffect(() => {
    if (!matterId || !justCreated || documents.some((d) => d.status === "ready")) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (++tries > 30) return clearInterval(timer);
      void fetch(`/api/documents?matterId=${encodeURIComponent(matterId)}`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { documents: [] }))
        .then((data: { documents?: MatterDocument[] }) => data.documents?.length && setDocuments(data.documents))
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [matterId, justCreated, documents]);

  // The name, forum and client are filled in from the papers once they are read, so look at the matter again.
  const [treeKey, setTreeKey] = useState(0);
  const refreshMatter = () => {
    if (!matterId) return;
    // The case tree is filled in by the server just after the papers are read, so look at it now and again a moment later.
    setTreeKey((k) => k + 1);
    // Arguments are drafted in the background once the side is known, which takes a little longer, so look again later too.
    for (const ms of [4000, 20000, 45000]) setTimeout(() => setTreeKey((k) => k + 1), ms);
    void getMatterFile(matterId).then((file) => file && (setMatter(file.matter), setEvents(file.events))).catch(() => undefined);
  };

  useEffect(() => {
    void params.then(({ id }) => {
      setMatterId(id);
      void fetch(`/api/documents?matterId=${encodeURIComponent(id)}`, { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { documents: [] }))
        .then((data: { documents?: MatterDocument[] }) => setDocuments(data.documents ?? []))
        .catch(() => setDocuments([]));
      Promise.all([getClientMatters(), listMatterConversations(id), getMatterFile(id).catch(() => null)])
        .then(([matters, chats, file]) => {
          setAllMatters(matters);
          setMatter(file?.matter ?? matters.find((item) => item.id === id) ?? null);
          setEvents(file?.events ?? []);
          setConversations(chats);
          setState("ready");
        })
        .catch(() => setState("error"));
    });
  }, [params]);

  // Counsel works in the chats, so the case file is refreshed while the page is open.
  useEffect(() => {
    if (!matterId) return;
    let active = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void getMatterFile(matterId).then((file) => {
        if (!active || !file) return;
        setMatter(file.matter);
        setEvents(file.events);
      }).catch(() => undefined);
    };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [matterId]);

  const chatHref = (conversationId: string) => {
    const chat = storeConversations.find((item) => item.id === conversationId) ?? conversations.find((item) => item.id === conversationId);
    return chat ? `/vakil/${chat.vakilId}?c=${encodeURIComponent(chat.id)}&matter=${encodeURIComponent(matterId)}` : null;
  };

  /** Resolves a checkpoint; returns a message when it could not be saved. */
  async function answer(eventId: string, resolution: "approved" | "changes", note: string): Promise<string | null> {
    try {
      const next = await answerCheckpoint(matterId, eventId, resolution, note);
      setEvents(next);
      const file = await getMatterFile(matterId).catch(() => null);
      if (file) setMatter(file.matter);
      return null;
    } catch {
      return "We could not save that. Please try again.";
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggleMatterArchive() {
    if (!matter || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await setMatterArchived(matterId, matter.status !== "Archived");
      invalidateClientMatters();
      setMatter(updated);
    } catch {
      setActionError("We could not update the matter. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function removeMatter() {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      await deleteMatterForever(matterId);
      invalidateClientMatters();
      for (const chat of conversations) deleteConversationLocally(chat.id);
      router.push("/matters");
    } catch {
      setActionError("We could not delete the matter. Please try again.");
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  async function newChat() {
    if (!matterId || !firstVakil || creating) return;
    setCreating(true);
    setActionError(null);
    try {
      const conversation = await createMatterChat(matterId, firstVakil.id);
      router.push(`/vakil/${firstVakil.id}?c=${encodeURIComponent(conversation.id)}&matter=${encodeURIComponent(matterId)}`);
    } catch {
      setActionError("We could not start a new chat. Please try again.");
      setCreating(false);
    }
  }

  // Archived is stored with the chat itself, in PostgreSQL.
  const archivedIds = conversations.filter((chat) => chat.archived).map((chat) => chat.id);

  function toggleArchive(id: string) {
    const on = !archivedIds.includes(id);
    const apply = (value: boolean) => {
      setConversations((current) => current.map((chat) => (chat.id === id ? { ...chat, archived: value } : chat)));
      updateConversationFlagsLocally(id, { archived: value });
    };
    apply(on);
    setConversationFlags(id, { archived: on }).catch(() => {
      apply(!on);
      setActionError("We could not update that chat. Please try again.");
    });
  }

  async function removeChat(conversation: Conversation) {
    if (!window.confirm(`Delete “${conversation.title || "Untitled chat"}”?`))
      return;
    try {
      await deleteConversation(conversation.id);
    } catch {
      setActionError("We could not delete that chat. Please try again.");
      return;
    }
    deleteConversationLocally(conversation.id);
    setConversations((current) =>
      current.filter((item) => item.id !== conversation.id),
    );
  }

  async function moveChat(
    conversation: Conversation,
    targetMatterId: string | null,
  ) {
    try {
      await moveConversationToMatter(conversation.id, targetMatterId);
    } catch {
      setActionError("We could not move that chat. Please try again.");
      setMovingId(null);
      return;
    }
    updateConversationMatterLocally(conversation.id, targetMatterId);
    setMovingId(null);
    if (targetMatterId !== matterId)
      setConversations((current) =>
        current.filter((item) => item.id !== conversation.id),
      );
  }

  if (state === "loading")
    return (
      <div role="status" className="mx-auto max-w-5xl px-5 py-12 text-foreground/60">
        Loading matter workspace…
      </div>
    );

  if (state === "error" || !matter)
    return (
      <div className="mx-auto max-w-5xl px-5 py-12">
        <Link href="/matters" className="inline-flex items-center gap-2 text-[13px] text-foreground/55 hover:text-foreground">
          <ArrowLeft className="size-4" />
          All matters
        </Link>
        <p role="alert" className="mt-8 text-[15px] text-foreground/70">
          {state === "error" ? "We could not load this matter. Please refresh the page." : "This matter was not found."}
        </p>
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
      <Link
        href="/matters"
        className="inline-flex items-center gap-2 text-[13px] text-foreground/55 hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All matters
      </Link>
      <div className="mt-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl tracking-[-0.04em] text-foreground sm:text-4xl">
            {matter.title}
          </h1>
          <p className="mt-2 text-[15px] text-foreground/70">
            {matter.client || "No client recorded"}, {" "}
            {matter.court || "Court not recorded"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span className={`rounded-full px-2.5 py-1 ${matter.status === "Active" ? "bg-emerald-500/10 text-emerald-300" : matter.status === "On hold" ? "bg-amber-500/10 text-amber-300" : "bg-highlight text-foreground/70"}`}>{matter.status}</span>
            {matter.nextDate && <span className="inline-flex items-center gap-1.5 text-foreground/70"><CalendarDays className="size-3.5" aria-hidden /> Next date: {formatMatterDate(matter.nextDate)}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {confirmDelete ? (
            <span className="flex items-center gap-2 rounded-lg border border-red-400/40 px-3 py-1.5 text-[12px] text-foreground/80">
              Delete this matter with its papers and all its chats? This cannot be undone.
              <button type="button" disabled={busy} onClick={() => void removeMatter()} className="rounded-md bg-red-500/90 px-2.5 py-1 text-white disabled:opacity-60">
                {busy ? "Deleting…" : "Delete"}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="btn-quiet px-2 py-1">Cancel</button>
            </span>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => void toggleMatterArchive()} className="btn-quiet inline-flex h-10 items-center gap-2 px-3 text-[13px]">
                <Archive className="size-4" />
                {matter.status === "Archived" ? "Restore" : "Archive"}
              </button>
              <button type="button" onClick={() => setConfirmDelete(true)} className="btn-quiet inline-flex h-10 items-center gap-2 px-3 text-[13px] text-red-300">
                <Trash2 className="size-4" />
                Delete
              </button>
            </>
          )}
          <KnowledgePicker scope="matter" id={matterId} placement="down" />
          <button
            type="button"
            onClick={() => void newChat()}
            disabled={!firstVakil || creating}
            className="btn-primary inline-flex h-10 items-center justify-center gap-2 px-4 text-[13px]"
          >
            <Plus className="size-4" />
            {creating ? "Creating…" : "New chat"}
          </button>
        </div>
      </div>
      {justCreated && (
        <p role="status" className="mt-6 rounded-xl bg-highlight px-4 py-3 text-[14px] text-foreground/85">
          Your matter has started. Lirava is reading the papers and will work out the parties, court and kind of case, then ask which side we are on.
        </p>
      )}
      <MatterNextAction matter={matter} matterId={matterId} documents={documents} events={events} chatHref={chatHref} />
      <nav aria-label="Matter sections" className="sticky top-0 z-20 -mx-2 mt-5 flex gap-1 overflow-x-auto border-y border-border bg-background/95 px-2 py-2 backdrop-blur sm:mx-0 sm:rounded-lg sm:border-x">
        {[["matter-overview", "Overview"], ["case-map", "Case map"], ["matter-documents", "Documents"], ["matter-chats", "Chats"]].map(([id, label]) => (
          <a key={id} href={`#${id}`} className="tap-target inline-flex shrink-0 items-center rounded-md px-3 text-[13px] text-foreground/70 transition-colors hover:bg-highlight hover:text-foreground">{label}</a>
        ))}
      </nav>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <div className="min-w-0">
          <div id="case-file" className="scroll-mt-20">
            <CaseFile events={events} chatHref={chatHref} onAnswer={answer} />
          </div>
          <CaseAnalysis onChange={refreshMatter} preparing={justCreated} matterId={matterId} readableDocuments={documents.filter((d) => d.status === "ready").length} />
          {actionError && (
            <p role="alert" className="mt-6 text-[13px] text-red-300">
              {actionError}
            </p>
          )}
          <section id="matter-chats" className="mt-10 scroll-mt-20">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl">Chats in this matter</h2>
          <span className="text-[12px] text-foreground/45">
            {conversations.length}{" "}
            {conversations.length === 1 ? "chat" : "chats"}
          </span>
        </div>
        {conversations.length === 0 ? (
          <div className="surface mt-5 flex min-h-52 flex-col items-center justify-center px-6 text-center">
            <MessageSquare className="size-6 text-brand" />
            <p className="mt-4 font-serif text-xl">
              Start the first matter chat
            </p>
            <p className="mt-2 text-[13px] text-foreground/50">
              Keep research, drafting, and follow-up conversations together
              here.
            </p>
            <button
              type="button"
              onClick={() => void newChat()}
              className="btn-secondary mt-5 h-9 px-4 text-[13px]"
            >
              Create chat
            </button>
          </div>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {conversations.map((conversation) => (
              <article
                key={conversation.id}
                className="surface p-5 transition-colors hover:border-brand/40"
              >
                <Link
                  href={`/vakil/${conversation.vakilId}?c=${encodeURIComponent(conversation.id)}&matter=${encodeURIComponent(matter.id)}`}
                  className="block"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-serif text-lg text-foreground">
                      {conversation.title || "Untitled chat"}
                    </p>
                    <MessageSquare className="size-4 shrink-0 text-brand" />
                  </div>
                  <p className="mt-3 text-[12px] text-foreground/45">
                    Updated {new Date(conversation.updatedAt).toLocaleString()}
                  </p>
                </Link>
                <div className="mt-4 flex items-center gap-1 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => toggleArchive(conversation.id)}
                    className="btn-quiet inline-flex h-8 items-center gap-1.5 px-2 text-[12px]"
                    title={
                      archivedIds.includes(conversation.id)
                        ? "Unarchive"
                        : "Archive"
                    }
                  >
                    <Archive className="size-3.5" />
                    {archivedIds.includes(conversation.id)
                      ? "Unarchive"
                      : "Archive"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMovingId(conversation.id)}
                    className="btn-quiet inline-flex h-8 items-center gap-1.5 px-2 text-[12px]"
                    title="Move to another matter"
                  >
                    <FolderKanban className="size-3.5" />
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeChat(conversation)}
                    className="btn-quiet ml-auto inline-flex h-8 items-center gap-1.5 px-2 text-[12px] text-red-300 hover:text-red-200"
                    title="Delete chat"
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
          </section>
          <section id="matter-documents" className="mt-12 scroll-mt-20">
            <Link href={`/matters/${encodeURIComponent(matter.id)}/documents`} className="surface motion-card flex items-center gap-3 p-4 transition-colors hover:border-brand/40">
              <FileText className="size-5 shrink-0 text-brand-readable" strokeWidth={1.5} />
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-xl">Documents</span>
                <span className="block text-[13px] text-foreground/55">
                  {documents.length} {documents.length === 1 ? "paper" : "papers"} in this case folder. Add more and the case map updates.
                </span>
              </span>
              <ArrowRight className="size-4 text-foreground/45" />
            </Link>
          </section>
        </div>
        <aside
          id="case-map"
          aria-label="Case tree"
          className="min-w-0 scroll-mt-20 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-1"
        >
          <CaseBrain refreshKey={treeKey} matterId={matterId} title={matter.title} />
        </aside>
      </div>
      {movingId && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
          onMouseDown={(event) => event.target === event.currentTarget && setMovingId(null)}
        >
          <div className="w-full max-w-sm rounded-2xl border border-border bg-background p-4">
            <h2 className="font-serif text-xl">Move chat to matter</h2>
            <div className="mt-4 space-y-1">
              {allMatters
                .filter((item) => item.id !== matterId)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { const chat = conversations.find((conversation) => conversation.id === movingId); if (chat) void moveChat(chat, item.id); }}
                    className="block w-full rounded-lg px-3 py-2 text-left text-[13px] hover:bg-highlight"
                  >
                    {item.title}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => { const chat = conversations.find((conversation) => conversation.id === movingId); if (chat) void moveChat(chat, null); }}
                className="block w-full rounded-lg px-3 py-2 text-left text-[13px] text-foreground/60 hover:bg-highlight"
              >
                Remove from matter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
