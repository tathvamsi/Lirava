"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Boxes,
  CalendarDays,
  Clock3,
  FolderKanban,
  MessageSquare,
  NotebookPen,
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
  "Compare BNS 2023 and IPC provisions for ",
  "Draft an anticipatory bail application under Section 482 BNSS for ",
  "Check Section 138 NI Act limitation dates for ",
  "Audit FIR and witness statements for contradictions",
];

const SHORTCUTS = [
  { href: "/matters/new", label: "New matter", detail: "Open a case file & intake", icon: Plus },
  { href: "/artifacts", label: "Drafts & documents", detail: "Court papers & exports", icon: Boxes },
  { href: "/knowledge", label: "Knowledge", detail: "Statutes & firm library", icon: BookOpen },
  { href: "/notes", label: "Notes", detail: "Research & hearing notes", icon: NotebookPen },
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

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="animate-page-rise mx-auto flex min-h-full w-full max-w-5xl flex-col px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:py-14">
        <header className="mb-6 text-center sm:mb-9">
          <h1 className="font-serif text-[32px] font-semibold leading-[1.05] tracking-[-0.05em] text-foreground sm:text-[48px]">
            {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
          </h1>
          <p className="mt-2 text-[14px] text-foreground/60">
            Ask a legal question, open a matter, or pick up where you left off.
          </p>
        </header>

        <section aria-label="Ask Lirava" className="mx-auto w-full max-w-[780px]">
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
              className="max-h-60 min-h-[48px] w-full resize-none border-0 bg-transparent px-1 py-2 text-[16px] leading-[1.5] tracking-default outline-none [field-sizing:content] placeholder:text-foreground/35"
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

          <div className="-mx-4 mt-3 flex flex-nowrap gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
            {STARTERS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setText(prompt);
                  inputRef.current?.focus();
                }}
                className="shrink-0 rounded-full border border-border/80 bg-card/50 px-3 py-1.5 text-[12px] text-foreground/65 transition-colors hover:border-brand/40 hover:bg-card hover:text-foreground"
              >
                {prompt.trim()}
              </button>
            ))}
          </div>

          {resumeMatter && (
            <Link
              href={`/matters/${encodeURIComponent(resumeMatter.id)}`}
              className="mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-border/80 bg-card/60 px-3 py-2 text-[13px] text-foreground/70 transition-colors hover:border-brand/40 hover:bg-card sm:px-4"
            >
              <Clock3 className="size-4 shrink-0 text-brand-readable" />
              <span className="shrink-0 font-medium text-foreground">Continue matter</span>
              <span className="min-w-0 flex-1 truncate text-foreground/55">{resumeMatter.title}</span>
              <ArrowRight className="size-4 shrink-0 text-brand-readable" />
            </Link>
          )}
        </section>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <section aria-label="Active matters" className="rounded-2xl border border-border/80 bg-card/50 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderKanban className="size-4 text-brand-readable" strokeWidth={1.75} />
                <h2 className="text-[14px] font-semibold text-foreground">Active matters</h2>
              </div>
              <div className="flex items-center gap-3 text-[12px]">
                <Link href="/matters/new" className="font-medium text-brand-readable hover:underline">
                  + New matter
                </Link>
                <Link href="/matters" className="text-foreground/55 hover:text-foreground">
                  View all
                </Link>
              </div>
            </div>

            {!mattersLoaded ? (
              <p className="py-6 text-center text-[13px] text-foreground/45">Loading matters…</p>
            ) : activeMatters.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center">
                <p className="text-[13px] text-foreground/60">No active matters yet.</p>
                <Link
                  href="/matters/new"
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-[12.5px] font-medium text-white hover:opacity-90"
                >
                  <Plus className="size-3.5" /> Create your first matter
                </Link>
              </div>
            ) : (
              <ul className="space-y-2">
                {activeMatters.map((matter) => {
                  const overdue = Boolean(matter.nextDate && matter.nextDate < today);
                  return (
                    <li key={matter.id}>
                      <Link
                        href={`/matters/${encodeURIComponent(matter.id)}`}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 transition-colors hover:border-brand/40 hover:bg-card"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-medium text-foreground">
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
                          <span className="shrink-0 rounded-md bg-highlight px-2 py-0.5 text-[11px] text-foreground/60">
                            {matter.status}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Recent chats" className="rounded-2xl border border-border/80 bg-card/50 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="size-4 text-brand-readable" strokeWidth={1.75} />
                <h2 className="text-[14px] font-semibold text-foreground">Recent chats</h2>
              </div>
              {target && (
                <Link href={`/vakil/${encodeURIComponent(target.id)}`} className="text-[12px] text-foreground/55 hover:text-foreground">
                  New chat
                </Link>
              )}
            </div>

            {!loaded ? (
              <p className="py-6 text-center text-[13px] text-foreground/45">Loading chats…</p>
            ) : recentChats.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center">
                <p className="text-[13px] text-foreground/60">
                  No recent chats yet. Ask a question above to begin.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {recentChats.map((chat) => {
                  const matterTitle = chat.matterId ? matterTitles.get(chat.matterId) : null;
                  return (
                    <li key={chat.id}>
                      <Link
                        href={`/vakil/${encodeURIComponent(chat.vakilId)}?c=${encodeURIComponent(chat.id)}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 transition-colors hover:border-brand/40 hover:bg-card"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-medium text-foreground">
                            {chat.title || "Untitled conversation"}
                          </div>
                          {matterTitle && (
                            <div className="mt-0.5 truncate text-[12px] text-foreground/55">
                              {matterTitle}
                            </div>
                          )}
                        </div>
                        <ArrowRight className="size-3.5 shrink-0 text-foreground/40" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <section aria-label="Workspace shortcuts" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {SHORTCUTS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-start gap-3 rounded-xl border border-border/70 bg-card/40 p-3.5 transition-colors hover:border-brand/40 hover:bg-card"
            >
              <item.icon className="mt-0.5 size-4 shrink-0 text-brand-readable" strokeWidth={1.75} />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-foreground">{item.label}</div>
                <div className="truncate text-[11.5px] text-foreground/55">{item.detail}</div>
              </div>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
}
