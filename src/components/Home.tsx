"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, ArrowUp, BriefcaseBusiness, CalendarDays, Clock3, MessageSquare, Plus, Scale, Sparkles } from "lucide-react";
import { startConversation } from "@/app/actions";
import { getClientMatters } from "@/lib/client-cache";
import { markRead, useStore } from "@/lib/store";
import type { Matter } from "@/lib/types";

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function statusClass(status: Matter["status"]): string {
  if (status === "Active") return "bg-emerald-500/10 text-emerald-300";
  if (status === "On hold") return "bg-amber-500/10 text-amber-300";
  return "bg-highlight text-foreground/55";
}

function stageLabel(stage: Matter["stage"]): string {
  const current = stage ?? "received";
  return current === "received" ? "Just received" : current === "review" ? "Ready for review" : current.charAt(0).toUpperCase() + current.slice(1);
}

export default function Home({ initialUser }: { initialUser?: { name: string } }) {
  const router = useRouter();
  const vakils = useStore((s) => s.vakils);
  const conversations = useStore((s) => s.conversations);
  const loaded = useStore((s) => s.loaded);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const firstName = initialUser?.name?.trim().split(/\s+/)[0] ?? "";
  const [matters, setMatters] = useState<Matter[]>([]);
  const [mattersLoading, setMattersLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void getClientMatters()
      .then((items) => active && setMatters(items.filter((matter) => matter.status !== "Archived")))
      .catch(() => undefined)
      .finally(() => active && setMattersLoading(false));
    return () => {
      active = false;
    };
  }, []);

  if (loaded && !vakils.length) {
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="animate-page-rise mx-auto flex min-h-full max-w-[880px] flex-col items-center justify-center px-4 py-16 text-center sm:px-8">
          <p className="text-foreground/60">Start a new conversation from the sidebar.</p>
        </div>
      </div>
    );
  }

  const target = vakils[0];
  const recentMatters = [...matters].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const attentionMatter = matters.find((matter) => matter.status === "On hold" || matter.nextDate);
  const resumeMatter = attentionMatter ?? recentMatters[0] ?? null;
  const activeMatters = matters.filter((matter) => matter.status === "Active").length;
  const openChats = conversations.filter((conversation) => !conversation.archived).length;
  const attentionCount = matters.filter((matter) => matter.status === "On hold" || matter.nextDate).length;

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
      <div className="animate-page-rise mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-8 sm:py-10">
        <header className="surface-raised relative isolate overflow-hidden p-5 sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-20 -z-10 size-64 rounded-full bg-brand/10 blur-3xl" />
          <div className="relative flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-[12px] text-brand-readable">
                <Sparkles className="size-3.5" strokeWidth={1.8} />
                <span>Workspace</span>
              </div>
              <h1 className="mt-3 max-w-2xl font-serif text-[38px] font-semibold leading-[1.03] tracking-[-0.05em] text-foreground sm:text-[52px]">
                {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
              </h1>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-foreground/65">
                Your matters, documents, and next decisions—kept together in one legal desk.
              </p>
            </div>
            <Link href="/matters/new" className="btn-primary h-11 w-fit shrink-0 px-4 text-[13px]">
              <Plus className="size-4" /> Start a matter
            </Link>
          </div>
          <div className="relative mt-8 grid grid-cols-3 gap-2 border-t border-border/70 pt-4 sm:max-w-xl sm:gap-8">
            <div>
              <p className="font-serif text-2xl tabular-nums tracking-[-0.04em] text-foreground">{activeMatters}</p>
              <p className="mt-1 text-[11px] text-foreground/50">Active matters</p>
            </div>
            <div>
              <p className="font-serif text-2xl tabular-nums tracking-[-0.04em] text-foreground">{openChats}</p>
              <p className="mt-1 text-[11px] text-foreground/50">Open conversations</p>
            </div>
            <div>
              <p className={`font-serif text-2xl tabular-nums tracking-[-0.04em] ${attentionCount ? "text-brand-readable" : "text-foreground"}`}>{attentionCount}</p>
              <p className="mt-1 text-[11px] text-foreground/50">Needs attention</p>
            </div>
          </div>
        </header>

        <section aria-labelledby="ask-heading" className="mt-10">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-brand-readable"><Scale className="size-4" strokeWidth={1.7} /><h2 id="ask-heading" className="font-serif text-xl font-semibold tracking-[-0.03em]">Ask Lirava</h2></div>
              <p className="mt-1 text-[13px] text-foreground/55">Start a general question, or open a matter first for document-grounded work.</p>
            </div>
            <span className="hidden text-[11px] text-foreground/40 sm:block">Press Enter to begin</span>
          </div>
          <div className="w-full max-w-[820px]">
            <div className="composer-shell rounded-2xl bg-card px-4 pt-3 pb-2 ring-1 ring-border/70 transition-shadow focus-within:ring-brand/45 sm:px-5">
              <textarea
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder={target ? "Message Lirava…" : "Loading…"}
                className="max-h-60 min-h-[48px] w-full resize-none border-0 bg-transparent px-1 py-2 text-[16px] leading-[1.5] tracking-default outline-none [field-sizing:content] placeholder:text-foreground/35"
              />
              <div className="flex items-center gap-2 pb-1">
                <button
                  className="ml-auto flex size-9 shrink-0 items-center justify-center text-foreground transition-opacity hover:opacity-70 disabled:cursor-not-allowed disabled:text-foreground/30"
                  disabled={pending || !text.trim()}
                  onClick={submit}
                  aria-label="Send"
                >
                  <ArrowUp className="size-4" strokeWidth={2.25} />
                </button>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="matters-heading" className="mt-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 id="matters-heading" className="font-serif text-xl font-semibold tracking-[-0.03em]">Your matters</h2>
              <p className="mt-1 text-[13px] text-foreground/55">Your latest legal work, documents, and conversations in one place.</p>
            </div>
            <Link href="/matters" className="inline-flex items-center gap-1 text-[13px] text-brand-readable hover:text-foreground">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {mattersLoading ? (
            <p role="status" className="mt-5 text-[13px] text-foreground/55">Loading matters…</p>
          ) : recentMatters.length ? (
            <div className="mt-5 grid gap-3 lg:grid-cols-3">
              {recentMatters.map((matter) => {
                const chats = conversations.filter((conversation) => conversation.matterId === matter.id).length;
                const date = formatDate(matter.nextDate);
                return (
                    <Link key={matter.id} href={`/matters/${encodeURIComponent(matter.id)}`} className="surface motion-card group relative block overflow-hidden border-l-2 border-l-brand/45 p-5 transition-colors hover:border-brand/60">
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                        <BriefcaseBusiness className="size-4" />
                      </span>
                      <span className={`rounded-full px-2 py-1 text-[11px] ${statusClass(matter.status)}`}>{matter.status}</span>
                    </div>
                    <h3 className="mt-5 truncate font-serif text-[21px] tracking-[-0.035em] text-foreground">{matter.title}</h3>
                    <p className="mt-1 truncate text-[13px] text-foreground/55">{matter.client || "Client not recorded"}</p>
                    <p className="mt-4 flex items-center gap-1.5 text-[11px] text-foreground/45"><Clock3 className="size-3.5" /> {stageLabel(matter.stage)}</p>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-border pt-3 text-[12px] text-foreground/50">
                      {date && <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" /> {date}</span>}
                      <span className="inline-flex items-center gap-1.5"><MessageSquare className="size-3.5" /> {chats} {chats === 1 ? "chat" : "chats"}</span>
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1 text-[12px] font-medium text-brand-readable">Open matter <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="surface mt-5 flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-serif text-lg tracking-[-0.025em]">No matter yet</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-foreground/55">Create one to keep its documents, research, and chats together.</p>
              </div>
              <Link href="/matters/new" className="btn-secondary h-9 shrink-0 px-3 text-[13px]">Create matter</Link>
            </div>
          )}
        </section>

        {resumeMatter && (
          <section aria-labelledby="attention-heading" className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/25 bg-brand/5 p-4 sm:items-center sm:justify-between sm:gap-5">
            {attentionMatter ? <AlertCircle className="mt-0.5 size-5 shrink-0 text-brand-readable" /> : <Clock3 className="mt-0.5 size-5 shrink-0 text-brand-readable" />}
            <div>
              <p className="text-[11px] font-medium text-brand-readable">{attentionMatter ? "Needs attention" : "Resume work"}</p>
              <h2 id="attention-heading" className="mt-1 font-medium text-foreground">{resumeMatter.title}</h2>
              <p className="mt-1 text-[13px] text-foreground/60">
                {attentionMatter?.status === "On hold" ? "This matter is on hold." : attentionMatter?.nextDate ? `Next date: ${formatDate(attentionMatter.nextDate) ?? "not recorded"}.` : "Continue with your most recently updated matter."}
              </p>
            </div>
            <Link href={`/matters/${encodeURIComponent(resumeMatter.id)}`} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand-readable hover:text-foreground sm:mt-0">
              {attentionMatter ? "Review matter" : "Continue matter"} <ArrowRight className="size-3.5" />
            </Link>
          </section>
        )}
      </div>
    </div>
  );
}
