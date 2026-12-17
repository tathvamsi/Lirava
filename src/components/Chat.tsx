"use client";

import { Suspense, memo, use, useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Markdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AppWindow, ArrowUp, Plus, Brain, Download,
  FileText, Paperclip, Check, Clock, Globe, KeyRound,
  Laptop, MessageSquare, MonitorSmartphone, Search, ShieldAlert, Sparkles,
  Terminal, X, Folder, Scale, Copy, ThumbsUp, ThumbsDown, RotateCcw, Square, PanelRight,
} from "lucide-react";
import { renameConversation, sendMessage, startConversation } from "@/app/actions";
import {
  addArtifactLocally,
  addConversationLocally,
  addMessageLocally,
  deleteConversationLocally,
  mergeMessages,
  removeMessageLocally,
  renameConversationLocally,
  setActiveArtifact,
  setBoardWidthPreference,
  useConversationMessages,
  useStore,
  watchAnswer,
} from "@/lib/store";
import { ArtifactBoard, ArtifactCard } from "./artifacts";
import { SourceList } from "./SourceList";
import { CitationCheck } from "./chat/CitationCheck";
import { BottomLine, GapsBlock, NextMove } from "./chat/AnswerBlocks";
import { timelineComponents } from "./chat/Timeline";
import { certaintyOf, parseAnswerFormat, unconfirmedCitations } from "@/lib/answerFormat";
import { SourcePopup } from "./chat/SourcePopup";
import dynamic from "next/dynamic";
import type { ViewedDocument } from "./chat/DocumentViewer";

// Opened on demand, so they are not part of the first load of every chat.
const DocumentViewer = dynamic(() => import("./chat/DocumentViewer").then((m) => m.DocumentViewer), { ssr: false });
const CasePanel = dynamic(() => import("./chat/CasePanel").then((m) => m.CasePanel), { ssr: false });
import { PlanActions } from "./chat/PlanActions";
import { FeedbackForm, useAnswerFeedback } from "@/components/chat/AnswerFeedback";
import MatterApprovals from "@/components/chat/MatterApprovals";
import { SlashMenu, slashOptionId } from "./chat/SlashMenu";
import { expandSlashCommand, filterSlashCommands, slashCommandFor, slashQuery, type SlashCommand } from "@/lib/slashCommands";
import { WorkTrace, type TraceRow } from "./chat/WorkTrace";
import { ClarifyCard } from "./chat/ClarifyCard";
import KnowledgePicker from "./knowledge/KnowledgePicker";
import { isAnswersMessage, parseClarify } from "@/lib/clarify";
import { classifyOutput } from "@/lib/outputMode";
import { detectLegalDocument } from "@/lib/artifacts/detector";
import { parseToolCalls, toolIcon } from "@/lib/tool-calls";
import { stripThinkingBlocks } from "@/lib/strip-thinking";
import { buildConversationTitle } from "@/lib/conversation-title";
import type { AnswerFeedback, Attachment, Citation, DocumentArtifact, Vakil, Message } from "@/lib/types";

// ── History loader ───────────────────────────────────────────────────────────
const HISTORY_CACHE_TTL_MS = 30_000;
const HISTORY_CACHE_MAX = 50;
const historyLoads = new Map<string, { promise: Promise<true>; expiresAt: number }>();
function loadHistory(convId: string) {
  const existing = historyLoads.get(convId);
  if (existing && (existing.expiresAt === 0 || existing.expiresAt > Date.now())) {
    // Refresh insertion order so recently used chats survive the bounded cache.
    historyLoads.delete(convId);
    historyLoads.set(convId, existing);
    return existing.promise;
  }

  if (existing) historyLoads.delete(convId);
  const entry = { promise: Promise.resolve(true as const), expiresAt: 0 };
  entry.promise = fetch(`/api/conversations/${encodeURIComponent(convId)}`, { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Conversation history request failed (${response.status})`);
      const data = (await response.json()) as { messages?: Message[] };
      mergeMessages(data.messages ?? []);
      entry.expiresAt = Date.now() + HISTORY_CACHE_TTL_MS;
      return true as const;
    })
    .catch(() => {
      // Do not cache failures: a later visit can recover after a transient network/API issue.
      if (historyLoads.get(convId) === entry) historyLoads.delete(convId);
      return true as const;
    });
  historyLoads.set(convId, entry);
  while (historyLoads.size > HISTORY_CACHE_MAX) {
    const oldest = historyLoads.keys().next().value;
    if (!oldest) break;
    historyLoads.delete(oldest);
  }
  return entry.promise;
}
/** Whether the server already saved this message (a send can time out after the server received it). */
async function serverHasMessage(convId: string, messageId: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/conversations/${encodeURIComponent(convId)}`, { cache: "no-store" });
    if (!response.ok) return false;
    const data = (await response.json()) as { messages?: Array<{ id: string }> };
    return Boolean(data.messages?.some((message) => message.id === messageId));
  } catch {
    return false;
  }
}

function HistoryLoader({ convId }: { convId: string }) {
  use(loadHistory(convId));
  return null;
}

// ── Chat max-width: matches ChatGPT / Claude centered column ─────────────────
const COL = "mx-auto w-full max-w-[768px]";

/** `conversation`: a conversation id, "new" for a fresh chat, or undefined for the vakil's latest chat. */
export default function Chat({ vakil, conversation, matterId, matterLabel }: { vakil: Vakil; conversation?: string; matterId?: string; matterLabel?: string }) {
  const router = useRouter();
  const conversations = useStore((s) => s.conversations);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  const mine = useMemo(
    () =>
      conversations
        .filter(
          (c) =>
            c.vakilId === vakil.id,
        )
        .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)),
    [conversations, vakil.id],
  );

  const convId =
    conversation === "new"
      ? activeConvId
      : conversation ?? activeConvId ?? mine[0]?.id ?? null;

  // Belt and braces: never render content-less vakil rows (blank streaming
  // placeholders). The server no longer persists them; this hides stragglers.
  const messages = useConversationMessages(convId, vakil.id);
  const storeArtifacts = useStore((s) => s.artifacts);
  const activeId = useStore((s) => s.activeArtifactId);
  // The panel belongs to one chat: an artifact opened in another chat never shows here.
  const activeArtifactId = activeId && storeArtifacts.find((a) => a.id === activeId)?.conversationId === convId ? activeId : null;
  // The source behind a citation opens as a pop-up over the chat, so it never displaces a document or the case panel.
  const [sourceState, setOpenSource] = useState<{ citation: Citation; convId: string | null } | null>(null);
  const openSource = sourceState && sourceState.convId === convId ? sourceState.citation : null;
  // The case panel (outputs, case papers, case knowledge tree, sources used). An open document takes the pane first.
  // It opens by itself in a matter's chat on a wide screen, and remembers what the lawyer chose.
  const [caseOpen, setCaseOpen] = useState(false);
  const panelMatterId = matterId ?? conversations.find((c) => c.id === convId)?.matterId ?? null;
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("lirava.casePanel");
    } catch {
      /* storage can be blocked; fall back to the default */
    }
    const wide = typeof window !== "undefined" && window.innerWidth >= 1280;
    // Read after the first paint so the server and browser render the same page.
    // Keep matter chats focused on the conversation by default; the case panel
    // remains available from the header and remembers an explicit user choice.
    const timer = setTimeout(() => setCaseOpen(stored === "1" && wide), 0);
    return () => clearTimeout(timer);
  }, [panelMatterId]);
  const [openDocument, setOpenDocument] = useState<ViewedDocument | null>(null);
  // A new chat, or an artifact opening, replaces the paper that was open beside the chat.
  const [docOwner, setDocOwner] = useState<string | null>(null);
  const viewedDocument = openDocument && docOwner === `${convId}|${activeArtifactId ?? ""}` ? openDocument : null;
  const showDocument = (doc: ViewedDocument | null) => {
    setOpenDocument(doc);
    setDocOwner(doc ? `${convId}|${activeArtifactId ?? ""}` : null);
  };
  const rightPane: "artifact" | "case" | "document" | null = viewedDocument ? "document" : activeArtifactId ? "artifact" : caseOpen ? "case" : null;
  const toggleCasePanel = () => {
    const next = rightPane !== "case";
    if (next) setActiveArtifact(null);
    showDocument(null);
    setCaseOpen(next);
    try {
      localStorage.setItem("lirava.casePanel", next ? "1" : "0");
    } catch {
      /* the choice just is not remembered */
    }
  };
  // Opening or switching to a chat never opens a document or plan by itself: its card in the chat opens it. The one exception to
  // closing is a new chat getting its id, so a document being created by that first message stays open.
  const previousConvId = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const previous = previousConvId.current;
    previousConvId.current = convId;
    if (previous !== null) setActiveArtifact(null);
  }, [convId]);
  // Stable between renders, so rows that did not change are not re-rendered while an answer streams in.
  const openCitation = useCallback((citation: Citation) => {
    setOpenSource({ citation, convId });
  }, [convId]);
  const hasKey = useStore((s) => s.computer.hasKey || s.computer.openRouter !== null || s.computer.nvidia !== null || s.computer.groq !== null || s.computer.antigravity !== null);
  const [, start] = useTransition();
  const [submitting, setSubmitting] = useState(false);
  // An answer being written (or waiting for a free slot) for this chat, as reported by the live stream.
  const runPhase = useStore((s) => (convId ? s.running[convId] : undefined));
  const busy = submitting || Boolean(runPhase);
  const stopRequested = useRef(false);
  const [sendError, setSendError] = useState<string | null>(null);
  // Suggestion cards fill the composer (ChatGPT-style) instead of sending.
  const [draft, setDraft] = useState<{ text: string; nonce: number } | null>(null);
  const fillComposer = (text: string) => setDraft({ text, nonce: Date.now() });
  // A task prompt clicked in a plan (see PlanView) is put in the message box, ready to edit and send.
  useEffect(() => {
    const onPrompt = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string; conversationId?: string | null }>).detail;
      if (!detail?.text || (detail.conversationId && detail.conversationId !== convId)) return;
      // Below the wide layout the plan covers the message box, so it is closed to show it.
      if (window.innerWidth < 1024) setActiveArtifact(null);
      setDraft({ text: detail.text, nonce: Date.now() });
    };
    window.addEventListener("lirava:prompt", onPrompt);
    return () => window.removeEventListener("lirava:prompt", onPrompt);
  }, [convId]);

  const fresh = !messages.some((m) => m.role === "user" || m.from === "voice");
  const shown = fresh && messages[0]?.role === "vakil" ? messages.slice(1) : messages;
  const hasActiveVakilOutput =
    messages[messages.length - 1]?.role === "vakil" &&
    (messages[messages.length - 1]?.text || "").trim().length > 0;
  const workingHere =
    (busy || (vakil.status === "working" && (convId === mine[0]?.id || !convId))) &&
    !hasActiveVakilOutput;

  const send = (text: string, attachments: Attachment[] = []) => {
    if (submitting) return;
    stopRequested.current = false;
    setSendError(null);
    setSubmitting(true);

    const isFresh = !convId;
    const targetConvId = convId ?? `conv_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    const autoTitle = buildConversationTitle(text);
    const existingConversation = conversations.find((conversation) => conversation.id === targetConvId);
    const shouldAutoName = isFresh || !existingConversation?.title || /^(new matter chat|new consultation)$/i.test(existingConversation.title);
    if (isFresh) {
      setActiveConvId(targetConvId);
      addConversationLocally({
        id: targetConvId,
        vakilId: vakil.id,
        title: autoTitle,
        userId: "",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    }

    // 1. Immediately inject user message using its deterministic message id
    const userMsgId = `msg-${crypto.randomUUID()}`;
    const userMsg: Message = {
      id: userMsgId,
      vakilId: vakil.id,
      conversationId: targetConvId,
      role: "user",
      text,
      attachments,
      createdAt: Date.now(),
    };
    addMessageLocally(userMsg);

    start(async () => {
      try {
        let result:
          | { userMessage?: Message; assistantMessage?: Message; conversationId?: string }
          | undefined;

        if (convId) {
          try {
            result = await sendMessage(vakil.id, text, attachments, targetConvId, userMsgId);
          } catch (sendErr) {
            if (!/conversation not found/i.test(sendErr instanceof Error ? sendErr.message : "")) throw sendErr;
            // The server no longer has this chat (it was deleted, or it belongs to another account). The page still showed it,
            // so carry on in a new chat with the same question instead of failing.
            const freshId = `conv_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
            const startRes = await startConversation(vakil.id, text, attachments, freshId, userMsgId, matterId);
            deleteConversationLocally(targetConvId);
            addConversationLocally({ id: freshId, vakilId: vakil.id, title: autoTitle, userId: "", createdAt: Date.now(), updatedAt: Date.now() });
            addMessageLocally({ ...userMsg, conversationId: freshId });
            setActiveConvId(freshId);
            router.replace(`/vakil/${vakil.id}?c=${freshId}`);
            if (startRes?.assistantMessage) addMessageLocally({ ...startRes.assistantMessage, conversationId: freshId });
            return;
          }
        } else {
          const canonicalId = vakil.id;
          const startRes = await startConversation(vakil.id, text, attachments, targetConvId, userMsgId, matterId);
          result = startRes;
          router.replace(`/vakil/${canonicalId}?c=${targetConvId}`);
        }

        if (result?.assistantMessage) {
          addMessageLocally({ ...result.assistantMessage, conversationId: targetConvId });
        }
        if (shouldAutoName) {
          renameConversationLocally(targetConvId, autoTitle);
          void renameConversation(targetConvId, autoTitle).catch(() => undefined);
        }
      } catch (err) {
        console.error("Failed to send message:", err);
        if (stopRequested.current) return;
        // If the server already has the question, keep it on screen: the answer arrives through the live
        // stream, and sending it again would only ask the same question twice.
        if (await serverHasMessage(targetConvId, userMsgId)) {
          setSendError("This is taking longer than usual. Your question was received, and the answer will appear here when it is ready.");
          return;
        }
        removeMessageLocally(userMsgId);
        fillComposer(text);
        const raw = err instanceof Error ? err.message : "";
        const isNetworkErr = /connection|fetch|failed to fetch|econnrefused|network|abort/i.test(raw);
        setSendError(
          isNetworkErr
            ? "The legal intelligence service is momentarily reconnecting. Please try again in a few moments."
            : "Unable to send your message. Please try again."
        );
      } finally {
        setSubmitting(false);
      }
    });
  };
  // Ask the same question again for a fresh answer (the latest answer's Regenerate action).
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const regenerate = lastUser ? () => send(lastUser.text, lastUser.attachments ?? []) : undefined;

  // A question that never got an answer should not leave the screen silent.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  const lastMessage = messages[messages.length - 1];
  const unanswered = !fresh && !busy && vakil.status !== "working" && lastMessage?.role === "user" && now - lastMessage.createdAt > 45_000;

  // The answer normally arrives through the live stream. If that stream is down or silent, the saved chat is read until the
  // reply shows up, so the person never has to ask again or reload. It waits for the latest question while an answer is on its
  // way, or while the newest message is a recent question with no reply (the stream may never have said an answer was started).
  const waitingForReply = busy || (lastMessage?.role === "user" && now - lastMessage.createdAt < 10 * 60_000);
  const watchedQuestionId = convId && lastUser && waitingForReply ? lastUser.id : null;
  useEffect(() => {
    if (!convId || !watchedQuestionId) return;
    return watchAnswer(convId, watchedQuestionId);
  }, [convId, watchedQuestionId]);

  const stop = () => {
    if (!busy) return;
    stopRequested.current = true;
    void fetch("/api/agent/abort", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vakilId: vakil.id, conversationId: convId ?? undefined }),
    })
      .catch(() => undefined)
      .finally(() => setSubmitting(false));
  };
  // ── Resizable split pane between Chat area and Document Preview area ───────
  // The saved width comes from PostgreSQL (through the store); while dragging, the live width is kept here.
  const savedWidth = useStore((s) => s.boardWidth);
  const [dragWidth, setBoardWidth] = useState<number | null>(null);
  const boardWidth = dragWidth ?? savedWidth ?? (typeof window === "undefined" ? 640 : Math.round(Math.max(480, window.innerWidth * 0.5)));
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(1200);

  useEffect(() => {
    const updateW = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.getBoundingClientRect().width);
      } else {
        setContainerWidth(window.innerWidth);
      }
    };
    updateW();
    window.addEventListener("resize", updateW);
    return () => window.removeEventListener("resize", updateW);
  }, []);

  const handleSplitterPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startWidth = boardWidth;
    const totalW = containerRef.current?.getBoundingClientRect().width ?? window.innerWidth;

    setIsResizingSplit(true);

    const onPointerMove = (ev: PointerEvent) => {
      // Dragging left (ev.clientX < startX) -> delta is positive -> boardWidth grows; chat shrinks
      // Dragging right (ev.clientX > startX) -> delta is negative -> boardWidth shrinks; chat expands
      const deltaX = startX - ev.clientX;
      const minBoard = 280; // minimum document preview width
      const maxBoard = Math.max(minBoard, totalW - 280); // leaves at least 280px for chat

      const next = Math.max(minBoard, Math.min(maxBoard, startWidth + deltaX));
      setBoardWidth(next);
    };

    const onPointerUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      setIsResizingSplit(false);

      const deltaX = startX - ev.clientX;
      const curTotalW = containerRef.current?.getBoundingClientRect().width ?? window.innerWidth;
      const minBoard = 280;
      const maxBoard = Math.max(minBoard, curTotalW - 280);
      const finalW = Math.max(minBoard, Math.min(maxBoard, startWidth + deltaX));
      setBoardWidthPreference(Math.round(finalW));
      setBoardWidth(null);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleResetSplit = () => {
    const totalW = containerRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    const half = Math.round(totalW * 0.5);
    setBoardWidth(null);
    setBoardWidthPreference(half);
  };

  const minChatWidth = 320;
  const maxBoard = Math.max(280, containerWidth - minChatWidth - 10);
  const effectiveBoardWidth = Math.min(boardWidth, maxBoard);

  return (
    <div ref={containerRef} className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden animate-page-rise">
      {/* Global drag shield to catch all mouse events smoothly over iframes & selection */}
      {isResizingSplit && (
        <div className="fixed inset-0 z-50 cursor-col-resize select-none" />
      )}

      {/* Chat conversation column */}
      <div
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
          rightPane ? "hidden lg:flex" : ""
        } ${
          isResizingSplit
            ? "transition-none select-none pointer-events-none"
            : "transition-opacity duration-150"
        }`}
      >
        {convId && (
          <Suspense fallback={null}>
            <HistoryLoader convId={convId} />
          </Suspense>
        )}

        {convId && !fresh && (
          <button
            type="button"
            onClick={toggleCasePanel}
            aria-label={rightPane === "case" ? "Hide case map" : "Show case map"}
            aria-pressed={rightPane === "case"}
            title={rightPane === "case" ? "Hide case map" : "Case map"}
            className="btn-quiet absolute right-3 top-3 z-10 size-8 p-0"
          >
            <PanelRight className="size-4" />
          </button>
        )}

        {/* Scrollable message column — threads pin to newest via column-reverse.
            Fresh chats have nothing to pin, and reversing there anchors the
            scroll to the wrong end (clipping the welcome heading), so they
            lay out normally and scroll from the top. */}
        <div
          className={`soli-chat-scrollbar flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden ${
            fresh ? "" : "flex-col-reverse"
          }`}
        >
          <div className={`flex min-h-full min-w-0 shrink-0 flex-col px-4 sm:px-6 ${fresh ? "" : "justify-center"}`}>
            {!fresh && <div className="flex-1" />}

            {/* Welcome screen on fresh chat */}
            {fresh && (
              <div className={`${COL} flex flex-col items-center justify-center gap-6`}>
                <Welcome />
                <div className="w-full">
                  <MatterApprovals matterId={panelMatterId} />
                  <Composer key="new-centered" vakil={vakil} onSend={send} onStop={stop} submitting={busy} draft={draft} context={matterLabel} />
                </div>
              </div>
            )}

            {/* Message list */}
            <div className={`${COL} pt-6 pb-8 space-y-6`}>
              {(() => {
                // Consecutive activity messages become one work trace; it ends when the next message arrives.
                type Block = { type: "msg"; m: Message; i: number } | { type: "trace"; items: Message[]; key: string };
                const blocks: Block[] = [];
                shown.forEach((m, i) => {
                  if (m.role === "activity") {
                    const last = blocks[blocks.length - 1];
                    if (last?.type === "trace") last.items.push(m);
                    else blocks.push({ type: "trace", items: [m], key: m.id });
                  } else blocks.push({ type: "msg", m, i });
                });
                const working = busy || vakil.status === "working";
                const lastIsTrace = blocks[blocks.length - 1]?.type === "trace";
                return (
                  <>
                    {blocks.map((b, bi) => {
                      if (b.type === "trace") {
                        const live = bi === blocks.length - 1 && working;
                        const next = blocks[bi + 1];
                        const start = b.items[0].createdAt;
                        const end = next?.type === "msg" ? next.m.createdAt : b.items[b.items.length - 1].createdAt;
                        const rows: TraceRow[] = b.items.map((item) => {
                          const [label, ...rest] = item.text.split(" · ");
                          return { id: item.id, label, detail: rest.join(": "), Icon: ACTIVITY_ICON.find(([re]) => re.test(label))?.[1] ?? Sparkles };
                        });
                        return <WorkTrace key={b.key} rows={rows} live={live} queued={live && runPhase === "queued"} seconds={Math.round((end - start) / 1000)} />;
                      }
                      const { m, i } = b;
                      const isLastReply = m.role === "vakil" && i === shown.length - 1;
                      return (
                        <div key={m.id} className="animate-message-rise">
                          {(i === 0 || m.createdAt - shown[i - 1].createdAt > 60 * 60_000) && <DateSeparator ts={m.createdAt} />}
                          <MessageRow
                            m={m}
                            vakil={vakil}
                            isStreaming={isLastReply && working}
                            onOpenSource={openCitation}
                            onOpenDocument={showDocument}
                            onRegenerate={isLastReply && !working ? regenerate : undefined}
                            requestText={m.role === "vakil" ? requestBefore(shown, i) : null}
                            answeredText={m.role === "vakil" ? (shown.slice(i + 1).find((n) => n.role === "user")?.text ?? null) : null}
                            onClarify={m.role === "vakil" && !shown.slice(i + 1).some((n) => n.role === "user") ? (t) => send(t) : undefined}
                            clarifyDisabled={working}
                          />
                        </div>
                      );
                    })}
                    {workingHere && !lastIsTrace && <WorkTrace rows={[]} live queued={runPhase === "queued"} seconds={null} />}
                  </>
                );
              })()}
            </div>
          </div>
        </div>

        {/* Composer — same max-width column, pinned to bottom */}
        {!fresh && <div className="w-full min-w-0 shrink-0 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-6">
          {unanswered && !sendError && (
            <div className={`${COL} mb-2`}>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-[13px] text-muted">
                <span>No reply yet. Lirava hasn&apos;t answered your last message.</span>
                <button type="button" onClick={() => send(lastMessage.text, lastMessage.attachments ?? [])} className="shrink-0 font-medium text-brand-readable hover:underline">
                  Send again
                </button>
              </div>
            </div>
          )}
          {sendError && (
            <div className={`${COL} mb-2`}>
              <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/[0.08] px-3.5 py-2 text-[13px] text-destructive">
                <span>{sendError}</span>
                <button onClick={() => setSendError(null)} className="text-xs hover:underline">Dismiss</button>
              </div>
            </div>
          )}
          {!hasKey && (
            <div className={`${COL} mb-2`}>
              <div className="flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/[0.08] px-3.5 py-2 text-[13px]">
                <ShieldAlert className="size-4 shrink-0 text-warning" strokeWidth={1.75} />
                <span>The assistant isn&apos;t configured yet. Please contact your administrator.</span>
              </div>
            </div>
          )}
          <div className={COL}>
            <MatterApprovals matterId={panelMatterId} />
            <Composer key={convId ?? "new"} vakil={vakil} onSend={send} onStop={stop} submitting={busy} draft={draft} context={matterLabel} conversationId={convId} />
          </div>
        </div>}
      </div>

      {/* Artifact Board side panel with resizable split divider */}
      {rightPane === "case" && (
        <CasePanel
          key={panelMatterId ?? "none"}
          matterId={panelMatterId}
          onOpenDocument={showDocument}
          onClose={toggleCasePanel}
          width={Math.min(Math.max(effectiveBoardWidth, 420), 560)}
        />
      )}
      {rightPane === "artifact" && (
        <>
          <PaneSplitter
            onPointerDown={handleSplitterPointerDown}
            onDoubleClick={handleResetSplit}
            isDragging={isResizingSplit}
            chatPercent={Math.max(10, Math.min(90, Math.round(((containerWidth - effectiveBoardWidth) / (containerWidth || 1)) * 100)))}
            boardPercent={Math.max(10, Math.min(90, Math.round((effectiveBoardWidth / (containerWidth || 1)) * 100)))}
          />
          <ArtifactBoard
            conversationId={convId}
            onClose={() => setActiveArtifact(null)}
            width={effectiveBoardWidth}
            isDragging={isResizingSplit}
            onResetWidth={handleResetSplit}
          />
        </>
      )}

      {/* A case paper: opened in the board beside the chat, like an artifact. */}
      {rightPane === "document" && viewedDocument && (
        <>
          <PaneSplitter
            onPointerDown={handleSplitterPointerDown}
            onDoubleClick={handleResetSplit}
            isDragging={isResizingSplit}
            chatPercent={Math.max(10, Math.min(90, Math.round(((containerWidth - effectiveBoardWidth) / (containerWidth || 1)) * 100)))}
            boardPercent={Math.max(10, Math.min(90, Math.round((effectiveBoardWidth / (containerWidth || 1)) * 100)))}
          />
          <DocumentViewer key={`${viewedDocument.id}-${viewedDocument.page ?? 0}`} variant="panel" width={effectiveBoardWidth} doc={viewedDocument} onClose={() => showDocument(null)} />
        </>
      )}
      {/* The source behind a citation: a pop-up over the chat. */}
      {openSource && <SourcePopup key={`${openSource.label}-${openSource.kind === "document" ? `${openSource.fileId}-${openSource.page}` : openSource.title}`} citation={openSource} onClose={() => setOpenSource(null)} onOpenDocument={showDocument} />}
    </div>
  );
}

// ── Two-Way Split Pane Divider ──────────────────────────────────────────────
function PaneSplitter({
  onPointerDown,
  onDoubleClick,
  isDragging,
  chatPercent,
  boardPercent,
}: {
  onPointerDown: (e: React.PointerEvent) => void;
  onDoubleClick: () => void;
  isDragging: boolean;
  chatPercent: number;
  boardPercent: number;
}) {
  return (
    <div
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      title="Drag left/right to resize Chat & Document Preview · Double-click for 50/50 split"
      className="group relative z-40 hidden lg:flex w-2.5 shrink-0 cursor-col-resize select-none touch-none items-center justify-center transition-colors hover:bg-brand/10"
    >
      {/* Hairline guide */}
      <div
        className={`h-full w-px transition-colors duration-150 ${
          isDragging ? "w-[2px] bg-brand" : "bg-border group-hover:bg-brand/60"
        }`}
      />

      {/* Center grip handle with grab vakils */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center rounded-full border border-border bg-card py-2.5 px-1 shadow-sm transition-colors duration-150 ${
          isDragging
            ? "border-brand ring-2 ring-brand/30 scale-105 opacity-100"
            : "opacity-0 group-hover:opacity-100"
        }`}
      >
        <div className="flex flex-col items-center gap-1 text-foreground/60">
          <span className="size-1 rounded-full bg-current" />
          <span className="size-1 rounded-full bg-current" />
          <span className="size-1 rounded-full bg-current" />
        </div>
      </div>

      {/* Floating ratio indicator pill while dragging */}
      {isDragging && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-brand/20 bg-card/95 px-3 py-1 text-[11px] font-semibold text-foreground shadow-md">
          <span className="text-foreground/60">Chat {chatPercent}%</span>
          <span className="text-brand">/</span>
          <span className="text-brand">Doc {boardPercent}%</span>
        </div>
      )}
    </div>
  );
}

// ── Welcome screen — ChatGPT / Claude / Gemini hybrid ──────────────────────
// Centered greeting with 2x2 suggestion cards. Clicking a card fills the
// composer below (ChatGPT-style) — nothing is sent until the user hits Send.
function Welcome() {
  const [greeting, setGreeting] = useState("Welcome back.");
  useEffect(() => {
    // Chosen after hydration on purpose: it depends on the visitor's local time, which the server cannot know.
    const hour = new Date().getHours();
    const options = hour < 5
      ? ["Burning the midnight oil?", "Late-night thinking, made easier."]
      : hour < 12
        ? ["Good morning. What are we working on?", "A fresh day for clear arguments.", "Good morning. Let’s make progress."]
        : hour < 17
          ? ["Good afternoon. What’s on your desk?", "Let’s make the next legal task lighter.", "A good time to sharpen the argument."]
          : hour < 21
            ? ["Good evening. Let’s close the loop.", "Still working? I’m here with you.", "Let’s turn today’s questions into a clear next step."]
            : ["A quiet moment for careful thinking.", "Good night. Let’s get one more thing right.", "Late work deserves a little backup."];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGreeting([...options, "What should we tackle first?", "Bring me the matter on your mind.", "Ready when you are."][Math.floor(Math.random() * (options.length + 3))]);
  }, []);
  return (
    <div className="flex flex-col items-center px-2 pt-10 pb-4 text-center sm:pt-16 animate-page-rise">
      <h1 className="max-w-[540px] font-serif text-[36px] leading-[1.18] font-normal tracking-[-0.035em] text-balance text-foreground sm:text-[48px]">
        {greeting}
      </h1>
    </div>
  );
}

// ── File upload helpers ──────────────────────────────────────────────────────
type Upload = { key: string; name: string; state: "uploading" | "done" | "error"; file?: Attachment; error?: string };

async function uploadFiles(vakilId: string, list: File[]): Promise<{ files?: Attachment[]; error?: string }> {
  const form = new FormData();
  for (const f of list) form.append("file", f);
  try {
    const r = await fetch(`/api/vakils/${vakilId}/files`, { method: "POST", body: form });
    const data = (await r.json().catch(() => ({}))) as { files?: Attachment[]; error?: string };
    if (!r.ok) return { error: data.error ?? "Upload failed" };
    return data;
  } catch {
    return { error: "Upload failed. Check your connection and try again." };
  }
}

// ── Composer ─────────────────────────────────────────────────────────────────
function Composer({ vakil, onSend, onStop, submitting = false, draft = null, context, conversationId = null }: { vakil: Vakil; onSend: (text: string, attachments: Attachment[]) => void; onStop?: () => void; submitting?: boolean; draft?: { text: string; nonce: number } | null; context?: string; conversationId?: string | null }) {
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pending] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const slashId = useId();
  const hasMatterForMenu = Boolean(context);
  const [slashIndex, setSlashIndex] = useState(0);
  // Escape closes the list until the text changes again.
  const [slashDismissed, setSlashDismissed] = useState(false);
  const slashMatches = useMemo(() => {
    const q = slashQuery(text);
    if (q === null) return [];
    // Outside a matter the ones that need one go last, so the first row is always something Enter can choose.
    const found = filterSlashCommands(q);
    return hasMatterForMenu ? found : [...found.filter((c) => !c.needsMatter), ...found.filter((c) => c.needsMatter)];
  }, [text, hasMatterForMenu]);
  const slashOpen = slashMatches.length > 0 && !slashDismissed;
  const slashActive = Math.min(slashIndex, Math.max(0, slashMatches.length - 1));
  const hasMatter = Boolean(context);
  const ready = uploads.filter((u) => u.state === "done" && u.file).map((u) => u.file!);
  const busy = uploads.some((u) => u.state === "uploading");

  // A suggestion card fills the input and focuses it; the user reviews and sends.
  useEffect(() => {
    if (!draft) return;
    const id = requestAnimationFrame(() => {
      setText(draft.text);
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(draft.text.length, draft.text.length);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [draft]);

  const addFiles = (list: File[]) => {
    if (!list.length) return;
    const batch = list.map((f) => ({ key: `${f.name}-${f.size}-${Math.random()}`, name: f.name, state: "uploading" as const }));
    setUploads((u) => [...u, ...batch]);
    void uploadFiles(vakil.id, list).then((r) =>
      setUploads((u) =>
        u.map((x) => {
          const i = batch.findIndex((b) => b.key === x.key);
          if (i === -1) return x;
          return r.files?.[i] ? { ...x, state: "done", file: r.files[i] } : { ...x, state: "error", error: r.error ?? "Upload failed" };
        }),
      ),
    );
  };

  const pickSlash = (command: SlashCommand) => {
    if (command.needsMatter && !hasMatter) return;
    setText(command.prompt);
    setSlashIndex(0);
    setSlashDismissed(false);
    // The prompt is in the box for the lawyer to read and change; the cursor goes to the end so a trailing "Witness: " can be filled in.
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(command.prompt.length, command.prompt.length);
      }
    });
  };

  const submit = () => {
    const value = text.trim();
    if ((!value && !ready.length) || busy || submitting || pending) return;
    // "/cross-exam Mr. Rao" typed in full and sent means the same as picking it from the list.
    // (A command that needs a matter is sent as typed when there is none.)
    const command = slashCommandFor(value);
    const expanded = command && !(command.needsMatter && !hasMatter) ? expandSlashCommand(value) : null;
    setText("");
    setUploads([]);
    onSend(expanded ?? value, ready);
  };

  const onComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (slashOpen) {
      const last = slashMatches.length - 1;
      if (e.key === "ArrowDown") { e.preventDefault(); setSlashIndex(slashActive >= last ? 0 : slashActive + 1); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setSlashIndex(slashActive <= 0 ? last : slashActive - 1); return; }
      if (e.key === "Escape") { e.preventDefault(); setSlashDismissed(true); return; }
      if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
        e.preventDefault();
        pickSlash(slashMatches[slashActive]);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  };

  return (
    <div
      className="relative"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles([...e.dataTransfer.files]); }}
    >
      {/* Outside the card: it clips what overflows, and the list has to float above it. */}
      {slashOpen && (
        <SlashMenu id={slashId} commands={slashMatches} active={slashActive} hasMatter={hasMatter} onHover={setSlashIndex} onPick={pickSlash} />
      )}
      <div
        className={`composer-shell rounded-2xl bg-card px-4 pt-3 pb-2 transition-colors ${dragging ? "border-brand border-dashed" : "border-transparent"}`}
      >
        {uploads.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5 px-1 pt-1">
            {uploads.map((u) => (
              <span
                key={u.key}
                className={`flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] ${u.state === "error" ? "border-destructive/40 text-destructive" : "border-border bg-popover text-foreground/70"}`}
                title={u.error ?? u.file?.index?.note}
              >
                <Paperclip className="size-3" strokeWidth={1.75} />
                <span className="max-w-40 truncate">{u.name}</span>
                {u.state === "uploading" && <span className="font-mono text-[12px] text-foreground/70">Uploading…</span>}
                {u.state === "done" && u.file?.index && u.file.index.status !== "ready" && (
                  <span className="text-[12px] text-amber-300">Not searchable</span>
                )}
                <button onClick={() => setUploads((x) => x.filter((y) => y.key !== u.key))} aria-label={`Remove ${u.name}`} className="text-foreground/55 hover:text-foreground">
                  <X className="size-3" strokeWidth={2} />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          autoFocus
          aria-label="Message Lirava"
          aria-controls={slashOpen ? slashId : undefined}
          aria-activedescendant={slashOpen ? slashOptionId(slashId, slashActive) : undefined}
          aria-autocomplete="list"
          value={text}
          onChange={(e) => { setText(e.target.value); setSlashIndex(0); setSlashDismissed(false); }}
          onPaste={(e) => { const pasted = [...e.clipboardData.files]; if (pasted.length) { e.preventDefault(); addFiles(pasted); } }}
          onKeyDown={onComposerKeyDown}
          placeholder={dragging ? "Drop files to attach" : context ? "Ask about this matter…" : "Message Lirava…"}
          className="max-h-52 min-h-[44px] w-full resize-none border-0 bg-transparent px-1 py-2 text-[16px] leading-[1.5] tracking-default outline-none [field-sizing:content] placeholder:text-muted"
        />

        <div className="flex min-w-0 items-center gap-1 pb-1">
          <label
            className="tap-target flex shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground/65 transition-colors hover:bg-highlight hover:text-foreground"
            title="Attach files"
          >
            <Plus className="size-[18px]" strokeWidth={1.75} />
            <input type="file" multiple className="hidden" onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </label>

          {context && (
            <span className="inline-flex h-7 min-w-0 max-w-[40%] items-center gap-1.5 rounded-md border border-border px-2 text-[13px] text-foreground/70 sm:max-w-[55%]" title={`Answers use this matter: ${context}`}>
              <Folder className="size-3 shrink-0" strokeWidth={1.75} />
              <span className="truncate">{context}</span>
            </span>
          )}

          {conversationId && <KnowledgePicker scope="conversation" id={conversationId} />}

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {submitting && onStop ? (
              <button type="button" className="tap-target flex shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-85" onClick={onStop} aria-label="Stop response" title="Stop response">
                <Square className="size-3.5 fill-current" strokeWidth={2} />
              </button>
            ) : (
              <button
                type="button"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-highlight disabled:text-foreground/35 md:size-9"
                disabled={submitting || pending || busy || (!text.trim() && !ready.length)}
                onClick={submit}
                aria-label="Send"
                title="Send (Enter)"
              >
                <ArrowUp className="size-4" strokeWidth={2.25} />
              </button>
            )}
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[12px] leading-5 text-foreground/65 sm:text-[13px]">
        Enter to send · Shift+Enter for a new line · / for commands · Lirava can make mistakes. Check important info.
      </p>
    </div>
  );
}

// ── Attachments ──────────────────────────────────────────────────────────────
function Attachments({ items, align = "start", onOpenDocument }: { items: Attachment[]; align?: "start" | "end"; onOpenDocument?: (doc: ViewedDocument) => void }) {
  const images = items.filter((a) => /^image\/(png|jpeg|gif|webp)$/.test(a.mime));
  const others = items.filter((a) => !images.includes(a));
  const size = (n: number) => (n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  return (
    <div className={`mt-2 flex flex-wrap gap-2 ${align === "end" ? "justify-end" : ""}`}>
      {images.map((a) => (
        <a
          key={a.id}
          href={`/api/files/${a.id}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            if (!onOpenDocument) return;
            e.preventDefault();
            onOpenDocument({ id: a.id, name: a.name });
          }}
          className="block overflow-hidden rounded-xl border border-border bg-card"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/files/${a.id}`} alt={a.name} className="max-h-64 max-w-[340px] object-contain" />
        </a>
      ))}
      {others.map((a) => (
        <a
          key={a.id}
          href={`/api/files/${a.id}${a.mime === "application/pdf" ? "" : "?download=1"}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            // PDFs open in the viewer over the chat; other files download as before.
            if (!onOpenDocument || a.mime !== "application/pdf") return;
            e.preventDefault();
            onOpenDocument({ id: a.id, name: a.name });
          }}
          className="surface flex items-center gap-2.5 px-3 py-2 transition-colors hover:border-brand/40"
        >
          <FileText className="size-4 shrink-0 text-foreground/60" strokeWidth={1.5} />
          <span className="min-w-0">
            <span className="block max-w-56 truncate text-[13px]">{a.name}</span>
            <span className="block text-[11px] text-foreground/60">{size(a.size)}</span>
          </span>
          <Download className="size-3.5 text-foreground/55" strokeWidth={1.75} />
        </a>
      ))}
    </div>
  );
}

// ── Activity icon map ────────────────────────────────────────────────────────
const ACTIVITY_ICON: [RegExp, typeof Globe][] = [
  [/^Searched|^Searching/, Search],
  [/^Browsing|^Reading the web/, Globe],
  [/^Using its computer/, MonitorSmartphone],
  [/^Running commands|^Reading a file|^Writing a file/, Terminal],
  [/^Signing in/, KeyRound],
  [/^On your computer/, Laptop],
  [/^Remember|^Updating memory/, Brain],
  [/^Setting up a routine|^Updating routines/, Clock],
  [/^Messaging/, MessageSquare],
  [/^Learning a skill|^Using a skill/, Sparkles],
  [/^Finding app tools|^Using an app|^Connecting an app/, AppWindow],
  [/^Blocked/, X],
];

// ── MessageRow ───────────────────────────────────────────────────────────────
/**
 * One chat line. In channels, `showName` labels which vakil wrote it. Memoized: while an answer streams in, only the
 * line being written changes, so every earlier line (and its Markdown) is left alone instead of re-rendered per chunk.
 */
/** What the user asked for in the message a reply answers; an answer to a question card stands for the request it answered. */
function requestBefore(list: Message[], index: number): string | null {
  for (let j = index - 1; j >= 0; j--) {
    if (list[j].role === "user" && !isAnswersMessage(list[j].text)) return list[j].text;
  }
  return null;
}

export const MessageRow = memo(function MessageRow({
  m,
  vakil,
  showName = false,
  isStreaming = false,
  onOpenSource,
  onOpenDocument,
  onRegenerate,
  requestText = null,
  answeredText = null,
  onClarify,
  clarifyDisabled = false,
}: {
  m: Message;
  vakil: Vakil;
  showName?: boolean;
  isStreaming?: boolean;
  onOpenSource?: (citation: Citation) => void;
  onOpenDocument?: (doc: ViewedDocument) => void;
  onRegenerate?: () => void;
  /** The user's reply to this message's question card, if they have already answered it. */
  /** The request this reply answers, so a plan or document can be shown as such while it is still being written. */
  requestText?: string | null;
  answeredText?: string | null;
  /** Sends the answers to the question card. */
  onClarify?: (text: string) => void;
  clarifyDisabled?: boolean;
}) {
  const artifacts = useStore((s) => s.artifacts);
  // What the citation checker found in this answer (live only), used for the bottom line's badge.
  const citationCheck = useStore((s) => s.citationChecks[m.id]);
  // How a question written in another language was understood in English (live only). It is what the search used, so a wrong translation is visible.
  const understood = useStore((s) => s.translations[m.id]);

  // Reasoning markup is presentation-only: keep the raw message in the store,
  // but do not let hidden content reach any user-facing assistant UI.
  const stripped = m.role === "vakil" ? stripThinkingBlocks(m.text) : m.text;
  // A question card the agent wrote is lifted out of the text and shown as an interactive card.
  const clarify = useMemo(
    () => (m.role === "vakil" ? parseClarify(stripped) : { prose: stripped, questions: null, pending: false }),
    [m.role, stripped],
  );
  const visibleText = clarify.prose;

  // Raw `TOOL <name> {json}` dumps arrive as plain text — pull them out and
  // render as quiet chips so the answer reads as prose, not a stack trace.
  const { prose, tools } = useMemo(
    () => (m.role === "vakil" && visibleText ? parseToolCalls(visibleText) : { prose: visibleText, tools: [] as ReturnType<typeof parseToolCalls>["tools"] }),
    [m.role, visibleText],
  );

  // Answers cite with bracketed labels like [D1], [S2], [T3] or [D1, T2] (a letter and a number: document passage,
  // statute, case-tree entry), or plain numbers like [1]. When the message carries the matching sources, each label
  // becomes a chip that opens that source in a pop-up.
  const citationMap = useMemo(() => new Map((m.citations ?? []).map((c) => [c.label, c] as const)), [m.citations]);
  const linkCites = useCallback(
    (text: string) => {
      if (!citationMap.size) return text;
      return text.replace(/\[((?:[A-Z]\d+|\d+)(?:\s*,\s*(?:[A-Z]\d+|\d+))*)\]/g, (whole, list: string) => {
        const numbers = list.split(",").map((s) => s.trim());
        if (!numbers.some((n) => citationMap.has(n))) return whole;
        return numbers.map((n) => (citationMap.has(n) ? `[${n}](cite:${n})` : `[${n}]`)).join("");
      });
    },
    [citationMap],
  );
  // An answer that starts with "Bottom line:" is shown as blocks (bottom line, body, gaps, next move); any other answer as written.
  const parts = useMemo(() => {
    if (m.role !== "vakil") return null;
    const p = parseAnswerFormat(prose);
    return p.bottomLine === null ? null : p;
  }, [m.role, prose]);
  const citedProse = useMemo(() => linkCites(parts ? parts.body : prose), [linkCites, parts, prose]);
  const markdownComponents = useMemo<Components>(
    () => ({
      ...timelineComponents,
      a: ({ href, children, title }) => {
        if (href?.startsWith("cite:")) {
          const n = href.slice(5);
          const citation = citationMap.get(n);
          const chip = "mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-border px-1 align-[1px] font-mono text-[10px] font-medium leading-none text-brand-readable";
          if (!citation || !onOpenSource) return <span className={chip}>{n}</span>;
          const where = citation.kind === "document" ? `${citation.name}, ${citation.unit === "page" ? "page" : "section"} ${citation.page}` : citation.title;
          return (
            <button type="button" onClick={() => onOpenSource(citation)} title={where} aria-label={`Open source ${n}: ${where}`} className={`${chip} transition-colors hover:border-brand/60 hover:bg-highlight`}>
              {n}
            </button>
          );
        }
        return <a href={href} title={title}>{children}</a>;
      },
    }),
    [citationMap, onOpenSource],
  );

  // ── User bubble (right-aligned, pill shape, dark background) ────────────
  if (m.role === "user") {
    return (
      <div className="flex justify-end animate-message-rise">
        <div className="flex max-w-[85%] flex-col items-end sm:max-w-[75%]">
          {m.from && (
            <span className="mb-1 text-[11px] text-foreground/60">
              {m.from.replace(/^vakil:/, "From ").replace(/^routine:/, "Routine: ")}
            </span>
          )}
          {m.text && (
            <div className="rounded-2xl rounded-br-sm bg-foreground px-4 py-3 text-base leading-[1.6] tracking-default whitespace-pre-wrap text-card">
              {m.text}
            </div>
          )}
          {!!m.attachments?.length && <Attachments items={m.attachments} align="end" onOpenDocument={onOpenDocument} />}
          {understood && (
            <p data-translation className="mt-1 max-w-full text-right text-[12px] leading-[1.45] text-foreground/60" title={`Translated from ${understood.language} for the search`}>
              <span className="font-medium">Understood as:</span> {understood.english}
            </p>
          )}
        </div>
      </div>
    );
  }

  // ── Activity pill (tool use status) ─────────────────────────────────────
  if (m.role === "activity") {
    const [label, ...rest] = m.text.split(" · ");
    const Icon = ACTIVITY_ICON.find(([re]) => re.test(label))?.[1] ?? Sparkles;
    return (
      <div className="motion-line flex min-w-0 items-center gap-2 rounded-full bg-card/55 px-2.5 py-1 text-foreground/60">
        <Icon className="size-3.5 shrink-0" strokeWidth={1.5} />
        {showName && <span className="shrink-0 text-[12px] text-foreground/55">Lirava</span>}
        <span className="shrink-0 text-[12px] font-medium whitespace-nowrap">{label}</span>
        {rest.length > 0 && <span className="truncate text-[11px] text-foreground/60">{rest.join(": ")}</span>}
      </div>
    );
  }

  // ── System message (centered hairline) ──────────────────────────────────
  if (m.role === "system") {
    return (
      <div className="flex items-center gap-3 py-2 animate-message-rise">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] text-foreground/60">{m.text}</span>
        <span className="h-px flex-1 bg-border" />
      </div>
    );
  }

  // ── Approval / question card ─────────────────────────────────────────────

  // ── Vakil reply (left-aligned, no bubble — Claude style) ──────────────────
  // A plan or document the agent wrote for this reply is saved as an artifact that remembers the message it came
  // from. The chat then shows it as a card; the text itself lives in the plan view or the document editor.
  const producedArtifact = m.role === "vakil" ? artifacts.find((a) => (a.metadata as { messageId?: string } | null)?.messageId === m.id) : undefined;
  const expectedMode = m.role === "vakil" && !clarify.questions ? classifyOutput(requestText) : null;
  const writingOutput = !producedArtifact && expectedMode !== null && isStreaming;

  const matchedArtifactId =
    m.artifactId ||
    producedArtifact?.id ||
    artifacts.find((a) =>
      m.attachments?.some((att) => att.id === a.fileId || att.id === a.pdfFileId || att.id === a.docxFileId),
    )?.id;

  const detectedDoc =
    !matchedArtifactId && m.role === "vakil" && visibleText ? detectLegalDocument(visibleText) : null;

  const artifactObj = matchedArtifactId ? artifacts.find((a) => a.id === matchedArtifactId) : null;
  const nonArtifactAttachments = m.attachments?.filter(
    (att) => !artifactObj || (att.id !== artifactObj.fileId && att.id !== artifactObj.pdfFileId && att.id !== artifactObj.docxFileId),
  ) ?? [];

  const hasProse = prose.replace(/[…\s]/g, "") !== "" && !producedArtifact && !writingOutput;
  const unconfirmed = isStreaming ? [] : unconfirmedCitations(citationCheck?.verdicts);
  const renderMarkdown = (linked: string) => (
    <Markdown remarkPlugins={[remarkGfm]} components={markdownComponents} urlTransform={(url) => (url.startsWith("cite:") ? url : defaultUrlTransform(url))}>
      {linked}
    </Markdown>
  );

  return (
    <div className="animate-message-rise">
      <div className="min-w-0 pt-0.5">
        {showName && (
          <div className="mb-1 text-[13px] font-medium text-foreground/70">Lirava</div>
        )}
        {m.title && (
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-sm bg-highlight px-1.5 py-0.5 text-[11px] font-medium text-highlight-foreground">
            <Sparkles className="size-3" strokeWidth={2} />
            {m.title}
          </div>
        )}

        {!!tools.length && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {tools.map((t, i) => {
              const Icon = toolIcon(t.tool);
              return (
                <span
                  key={`${t.tool}-${i}`}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-popover px-2.5 py-1 text-[12px] text-foreground/60"
                  title={t.detail ? `${t.label} — ${t.detail}` : t.label}
                >
                  <Icon className="size-3.5 shrink-0 text-brand" strokeWidth={2} />
                  <span className="truncate">{t.label}</span>
                  {t.detail && (
                    <span className="max-w-[16ch] truncate font-mono text-[11px] text-foreground/60">{t.detail}</span>
                  )}
                </span>
              );
            })}
          </div>
        )}

        {hasProse && (
          <div className="dot-prose">
            {parts ? (
              <>
                <BottomLine certainty={isStreaming ? null : certaintyOf(m.citations, citationCheck?.verdicts)}>{renderMarkdown(linkCites(parts.bottomLine ?? ""))}</BottomLine>
                {parts.body.trim() !== "" && renderMarkdown(citedProse)}
                {(parts.gaps || unconfirmed.length > 0) && <GapsBlock unconfirmed={unconfirmed}>{parts.gaps ? renderMarkdown(linkCites(parts.gaps)) : null}</GapsBlock>}
                {parts.nextMove && <NextMove>{renderMarkdown(linkCites(parts.nextMove))}</NextMove>}
              </>
            ) : (
              renderMarkdown(citedProse)
            )}
            {isStreaming && (
              <span className="ml-1 inline-block h-3.5 w-1.5 rounded-xs bg-brand animate-pulse align-middle" />
            )}
          </div>
        )}
        {writingOutput && (
          <p className="flex items-center gap-2 text-[14px] text-foreground/70" role="status">
            <span className="live-dot" aria-hidden="true" />
            {expectedMode === "plan" ? "Writing your plan…" : "Drafting your document…"}
          </p>
        )}
        {!hasProse && !tools.length && !m.text && !writingOutput && (
          <div className="dot-prose">
            <Markdown remarkPlugins={[remarkGfm]}>…</Markdown>
            {isStreaming && (
              <span className="ml-1 inline-block h-3.5 w-1.5 rounded-xs bg-brand animate-pulse align-middle" />
            )}
          </div>
        )}

        {clarify.questions && (
          <ClarifyCard
            questions={clarify.questions}
            answeredText={answeredText}
            disabled={clarifyDisabled || !onClarify}
            onSubmit={(t) => onClarify?.(t)}
          />
        )}
        {clarify.pending && (
          <p className="mt-2 flex items-center gap-2 text-[13px] text-foreground/60" role="status">
            <span className="live-dot" aria-hidden="true" /> Lirava is preparing a few questions…
          </p>
        )}

        {matchedArtifactId ? (
          <>
            <ArtifactCard artifactId={matchedArtifactId} />
            {/* A plan's to-dos and prompt suggestions sit here, in the chat, not inside the plan panel. */}
            <PlanActions artifactId={matchedArtifactId} />
          </>
        ) : detectedDoc ? (
          <DetectedDocCard message={m} content={visibleText} vakil={vakil} detected={detectedDoc} />
        ) : null}

        {!!nonArtifactAttachments.length && <Attachments items={nonArtifactAttachments} onOpenDocument={onOpenDocument} />}

        {!isStreaming && !!m.citations?.length && <SourceList citations={m.citations} onOpen={onOpenSource} />}

        {!isStreaming && <CitationCheck messageId={m.id} />}

        {/* Message action icons below the document card (Claude style) */}
        <MessageActions text={visibleText} onRegenerate={onRegenerate} messageId={m.id} conversationId={m.conversationId} feedback={m.feedback} canRate={!isStreaming} />
      </div>
    </div>
  );
});

function MessageActions({ text, onRegenerate, messageId, conversationId, feedback, canRate }: { text: string; onRegenerate?: () => void; messageId: string; conversationId?: string | null; feedback?: AnswerFeedback | null; canRate: boolean }) {
  const [copied, setCopied] = useState(false);
  const fb = useAnswerFeedback(messageId, canRate ? conversationId : null, feedback);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="mt-2.5">
      <div className="flex items-center gap-0.5 text-foreground/60 opacity-70 transition-opacity hover:opacity-100">
        <button
          type="button"
          onClick={copyText}
          className="btn-quiet size-7 p-0 rounded-md hover:text-foreground"
          title={copied ? "Copied" : "Copy to clipboard"}
          aria-label="Copy message"
        >
          {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => void fb.vote("up")}
          disabled={!fb.canRate}
          aria-pressed={fb.rating === "up"}
          className={`btn-quiet size-7 p-0 rounded-md hover:text-foreground disabled:opacity-40 ${fb.rating === "up" ? "text-foreground bg-highlight" : ""}`}
          title="Good response"
          aria-label="Good response"
        >
          <ThumbsUp className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void fb.vote("down")}
          disabled={!fb.canRate}
          aria-pressed={fb.rating === "down"}
          className={`btn-quiet size-7 p-0 rounded-md hover:text-foreground disabled:opacity-40 ${fb.rating === "down" ? "text-foreground bg-highlight" : ""}`}
          title="Bad response"
          aria-label="Bad response"
        >
          <ThumbsDown className="size-3.5" />
        </button>
        {onRegenerate && (
          <button
            type="button"
            onClick={onRegenerate}
            className="btn-quiet size-7 p-0 rounded-md hover:text-foreground"
            title="Ask again for a fresh answer"
            aria-label="Regenerate response"
          >
            <RotateCcw className="size-3.5" />
          </button>
        )}
        <span role="status" className="ml-2 text-[12px] text-foreground/60">
          {fb.error ? <span className="text-destructive">{fb.error}</span> : fb.thanks ? "Thanks, that helps us improve." : ""}
        </span>
      </div>
      {fb.formOpen && <FeedbackForm onSend={fb.send} onSkip={fb.closeForm} />}
    </div>
  );
}

function DetectedDocCard({
  message,
  content,
  vakil,
  detected,
}: {
  message: Message;
  content: string;
  vakil: Vakil;
  detected: { isLegalDoc: boolean; title: string; kind: string; content?: string };
}) {
  const [loading, setLoading] = useState(false);

  const handleOpen = async () => {
    // 1. Immediately create and activate artifact locally so Artifact Board opens instantly
    const artifactId = message.artifactId || `art_${message.id}`;
    const safeTitle = detected.title || "Legal Document";
    const localArtifact: DocumentArtifact = {
      id: artifactId,
      vakilId: vakil.id,
      conversationId: message.conversationId || null,
      title: safeTitle,
      filename: `${safeTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 50)}.pdf`,
      kind: (detected.kind as DocumentArtifact["kind"]) || "contract",
      content: detected.content || content,
      summary: `Legal Document: ${safeTitle}`,
      createdAt: message.createdAt || Date.now(),
      updatedAt: Date.now(),
    };
    addArtifactLocally(localArtifact);
    setActiveArtifact(artifactId);

    // 2. Persist to backend and update store with server-generated PDF file ID
    try {
      const res = await fetch("/api/artifacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vakilId: vakil.id,
          conversationId: message.conversationId,
          messageId: message.id,
          title: safeTitle,
          content: detected.content || content,
          kind: detected.kind,
          summary: `Legal Document: ${safeTitle}`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.artifact) {
          addArtifactLocally(data.artifact);
          setActiveArtifact(data.artifact.id);
        }
      }
    } catch (err) {
      console.error("Failed to sync artifact to backend:", err);
    }
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setLoading(true);
    try {
      const safeTitle = detected.title || "Legal Document";
      const res = await fetch("/api/artifacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vakilId: vakil.id,
          conversationId: message.conversationId,
          messageId: message.id,
          title: safeTitle,
          content: detected.content || content,
          kind: detected.kind,
          summary: `Legal Document: ${safeTitle}`,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const downloadId = data.artifact?.pdfFileId || data.artifact?.fileId;
        if (downloadId) {
          const a = document.createElement("a");
          a.href = `/api/files/${downloadId}?download=1`;
          a.download = data.artifact?.filename || `${safeTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        } else if (data.artifact?.id) {
          // No PDF could be made (for example the text is Hindi): the Word version carries it in full.
          const a = document.createElement("a");
          a.href = `/api/artifacts/${data.artifact.id}/export?format=docx`;
          a.download = `${safeTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.docx`;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      }
    } catch (err) {
      console.error("Failed to generate and download document:", err);
    } finally {
      setLoading(false);
    }
  };

  const Icon = detected.isLegalDoc ? Scale : FileText;

  return (
    <div
      onClick={handleOpen}
      className="group my-3 flex items-center justify-between gap-3.5 rounded-xl border border-border bg-card p-3 transition-colors hover:border-brand/40 hover:bg-popover/80 sm:px-4 sm:py-3.5 cursor-pointer"
      title="Click to view document in Artifact Board"
    >
      <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border bg-highlight text-foreground/70 transition-colors group-hover:border-brand/40 group-hover:bg-highlight group-hover:text-foreground">
        <Icon className="size-5" strokeWidth={1.5} />
      </div>

      <div className="min-w-0 flex-1">
        <h4 className="truncate text-[14px] sm:text-[15px] font-medium tracking-tight text-foreground transition-colors group-hover:text-foreground">
          {detected.title}
        </h4>
        <p className="mt-0.5 truncate text-[12px] text-foreground/50">
          Document, PDF
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={handleDownload}
          disabled={loading}
          className="btn-secondary h-8 px-3.5 text-[12px] sm:text-[13px] font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors shadow-2xs"
          title="Download Document"
        >
          <Download className="size-3.5 text-foreground/60" />
          <span>{loading ? "Preparing…" : "Download"}</span>
        </button>
      </div>
    </div>
  );
}

function DateSeparator({ ts }: { ts: number }) {
  const d = new Date(ts);
  const label = d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return <div className="py-4 text-center text-[11px] text-foreground/60">{label}</div>;
}
