"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Clock3,
  FolderKanban,
  MessageSquare,
  Plus,
} from "lucide-react";
import { startConversation } from "@/app/actions";
import { getClientMatters, subscribeClientMatters } from "@/lib/client-cache";
import { markRead, useStore } from "@/lib/store";
import type { Matter } from "@/lib/types";

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

const STARTERS = [
  { label: "BNS vs IPC", prompt: "Compare BNS 2023 and IPC provisions for " },
  { label: "Bail draft", prompt: "Draft an anticipatory bail application under Section 482 BNSS for " },
  { label: "138 NI timeline", prompt: "Check Section 138 NI Act limitation dates for " },
  { label: "Audit FIR", prompt: "Audit FIR and witness statements for contradictions" },
];

export default function Home({ initialUser }: { initialUser?: { name: string } }) {
  const router = useRouter();
  const vakils = useStore((s) => s.vakils);
  const conversations = useStore((s) => s.conversations);
  const loaded = useStore((s) => s.loaded);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const firstName = initialUser?.name?.trim().split(/\s+/)[0] ?? "";
  const [matters, setMatters] = useState<Matter[]>([]);
  const [mattersLoaded, setMattersLoaded] = useState(false);
  const [mobileTab, setMobileTab] = useState<"matters" | "chats">("matters");

  useEffect(() => {
    let active = true;
    const load = () => {
      void getClientMatters()
        .then((items) => {
          if (!active) return;
          setMatters(items);
          setMattersLoaded(true);
        })
        .catch(() => {
          if (active) setMattersLoaded(true);
        });
    };
    load();
    const unsubscribe = subscribeClientMatters(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const today = localDateKey();

  const { resumeMatter, activeMatters } = useMemo(() => {
    const open = matters.filter((m) => m.status !== "Archived");
    const attention = open
      .filter((m) => m.status === "On hold" || Boolean(m.nextDate && m.nextDate < today))
      .sort((a, b) => (a.nextDate || "9999-12-31").localeCompare(b.nextDate || "9999-12-31"))[0];
    const upcoming = open
      .filter((m) => m.nextDate && m.nextDate >= today)
      .sort((a, b) => (a.nextDate || "9999-12-31").localeCompare(b.nextDate || "9999-12-31"))[0];
    const sorted = [...open].sort((a, b) => {
      if (a.nextDate && b.nextDate) return a.nextDate.localeCompare(b.nextDate);
      if (a.nextDate) return -1;
      if (b.nextDate) return 1;
      return b.updatedAt - a.updatedAt;
    });
    return {
      resumeMatter: attention ?? upcoming ?? [...open].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null,
      activeMatters: sorted.slice(0, 4),
    };
  }, [matters, today]);

  const matterTitles = useMemo(
    () => new Map(matters.map((m) => [m.id, m.title])),
    [matters],
  );

  const recentChats = useMemo(
    () =>
      [...conversations]
        .filter((c) => !c.archived)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 4),
    [conversations],
  );

  const target = vakils[0];

  const submit = () => {
    const value = text.trim();
    if (!value || !target) return;
    setText("");
    start(async () => {
      const res = await startConversation(target.id, value, [], undefined, undefined, undefined);
      markRead(target.id);
      const canonicalId = target.id;
      const convId = res?.conversationId || (typeof res === "string" ? res : "");
      router.push(convId ? `/vakil/${canonicalId}?c=${convId}` : `/vakil/${canonicalId}`);
    });
  };

  const renderMatters = () => (
    <section aria-label="Active matters" className="rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderKanban className="size-4 text-brand-readable" strokeWidth={1.75} />
          <h2 className="text-[14px] font-semibold text-foreground">Active matters</h2>
        </div>
        <div className="flex items-center gap-3 text-[12.5px]">
          <Link href="/matters/new" className="py-1 font-medium text-brand-readable hover:underline">
            + New
          </Link>
          <Link href="/matters" className="py-1 text-foreground/55 hover:text-foreground">
            View all
          </Link>
        </div>
      </div>

      {!mattersLoaded ? (
        <p className="py-6 text-center text-[13px] text-foreground/45">Loading matters…</p>
      ) : activeMatters.length === 0 ? (
        <div className="py-5 text-center">
          <p className="text-[13px] text-foreground/60">No active matters yet.</p>
          <Link
            href="/matters/new"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-[13px] font-medium text-white hover:opacity-90"
          >
            <Plus className="size-3.5" /> Create matter
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {activeMatters.map((matter) => {
            const overdue = Boolean(matter.nextDate && matter.nextDate < today);
            return (
              <li key={matter.id}>
                <Link
                  href={`/matters/${encodeURIComponent(matter.id)}`}
                  className="flex min-h-12 items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-readable"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-foreground">
                      {matter.title}
                    </div>
                    <div className="mt-0.5 truncate text-[12px] text-foreground/55">
                      {[matter.client, matter.court].filter(Boolean).join(" · ") || matter.status}
                    </div>
                  </div>
                  {matter.nextDate ? (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        overdue
                          ? "bg-destructive/15 text-destructive"
                          : "bg-highlight text-foreground/70"
                      }`}
                    >
                      <CalendarDays className="size-3" />
                      {formatDate(matter.nextDate)}
                    </span>
                  ) : (
                    <ArrowRight className="size-4 shrink-0 text-foreground/35" />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  const renderChats = () => (
    <section aria-label="Recent chats" className="rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4 text-brand-readable" strokeWidth={1.75} />
          <h2 className="text-[14px] font-semibold text-foreground">Recent chats</h2>
        </div>
        {target && (
          <Link href={`/vakil/${encodeURIComponent(target.id)}`} className="py-1 text-[12.5px] text-foreground/55 hover:text-foreground">
            New chat
          </Link>
        )}
      </div>

      {!loaded ? (
        <p className="py-6 text-center text-[13px] text-foreground/45">Loading chats…</p>
      ) : recentChats.length === 0 ? (
        <div className="py-5 text-center">
          <p className="text-[13px] text-foreground/60">
            No recent chats yet. Ask a question above to begin.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border/50">
          {recentChats.map((chat) => {
            const matterTitle = chat.matterId ? matterTitles.get(chat.matterId) : null;
            return (
              <li key={chat.id}>
                <Link
                  href={`/vakil/${encodeURIComponent(chat.vakilId)}?c=${encodeURIComponent(chat.id)}`}
                  className="flex min-h-12 items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-readable"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-foreground">
                      {chat.title || "Untitled conversation"}
                    </div>
                    {matterTitle && (
                      <div className="mt-0.5 truncate text-[12px] text-foreground/55">
                        {matterTitle}
                      </div>
                    )}
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-foreground/35" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="animate-page-rise mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:py-12">
        <header className="mb-6 text-center sm:mb-8">
          <h1 className="font-serif text-[30px] font-semibold leading-[1.08] tracking-[-0.04em] text-foreground sm:text-[44px]">
            {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
          </h1>
        </header>

        <section aria-label="Ask Lirava" className="mx-auto w-full max-w-[720px]">
          <div className="composer-shell rounded-2xl bg-card px-4 pt-3 pb-2 ring-1 ring-border/70 transition-shadow focus-within:ring-brand/45 sm:px-5">
            <textarea
              ref={inputRef}
              rows={1}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={target ? "Message Lirava…" : loaded ? "Start a conversation from the sidebar" : "Loading…"}
              className="max-h-52 min-h-[48px] w-full resize-none border-0 bg-transparent px-1 py-2 text-[16px] leading-[1.5] tracking-default outline-none [field-sizing:content] placeholder:text-foreground/35"
            />
            <div className="flex items-center gap-2 pb-1">
              <button
                className="ml-auto flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-highlight disabled:text-foreground/35 md:size-9"
                disabled={pending || !text.trim()}
                onClick={submit}
                aria-label="Send"
              >
                <ArrowUp className="size-4" strokeWidth={2.25} />
              </button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {STARTERS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setText(item.prompt);
                  inputRef.current?.focus();
                }}
                className="rounded-full border border-border/70 bg-card/40 px-3 py-1.5 text-[12px] text-foreground/70 transition-colors hover:border-brand/40 hover:bg-card hover:text-foreground"
              >
                {item.label}
              </button>
            ))}
          </div>

          {resumeMatter && (
            <Link
              href={`/matters/${encodeURIComponent(resumeMatter.id)}`}
              className="mt-4 flex min-h-11 items-center gap-2.5 rounded-xl border border-border/70 bg-card/40 px-3.5 py-2 text-[13px] text-foreground/75 transition-colors hover:border-brand/40 hover:bg-card"
            >
              <Clock3 className="size-4 shrink-0 text-brand-readable" />
              <span className="shrink-0 font-medium text-foreground">Continue</span>
              <span className="min-w-0 flex-1 truncate text-foreground/60">{resumeMatter.title}</span>
              <ArrowRight className="size-4 shrink-0 text-brand-readable" />
            </Link>
          )}
        </section>

        {/* Mobile: single segmented switcher to keep the screen airy */}
        <div className="mt-7 lg:hidden">
          <div className="mb-3 grid grid-cols-2 rounded-xl border border-border/70 bg-card/40 p-1 text-[13px]" role="tablist" aria-label="Workspace sections">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "matters"}
              onClick={() => setMobileTab("matters")}
              className={`min-h-9 rounded-lg font-medium transition-colors ${
                mobileTab === "matters" ? "bg-highlight text-foreground" : "text-foreground/60 hover:text-foreground"
              }`}
            >
              Matters{activeMatters.length ? ` (${activeMatters.length})` : ""}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === "chats"}
              onClick={() => setMobileTab("chats")}
              className={`min-h-9 rounded-lg font-medium transition-colors ${
                mobileTab === "chats" ? "bg-highlight text-foreground" : "text-foreground/60 hover:text-foreground"
              }`}
            >
              Recent chats{recentChats.length ? ` (${recentChats.length})` : ""}
            </button>
          </div>
          {mobileTab === "matters" ? renderMatters() : renderChats()}
        </div>

        {/* Desktop: side-by-side matters and recent chats */}
        <div className="mt-9 hidden gap-6 lg:grid lg:grid-cols-2">
          {renderMatters()}
          {renderChats()}
        </div>
      </div>
    </div>
  );
}
