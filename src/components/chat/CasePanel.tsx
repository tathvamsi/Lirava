"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { BookOpen, CalendarClock, ChevronDown, ExternalLink, FileText, Network, ScrollText, ShieldAlert, X } from "lucide-react";
import { getCaseAnalysis, getMatterFile, listCaseNodes } from "@/app/actions";
import { setActiveArtifact, useStore } from "@/lib/store";
import type { CaseAnalysis, CaseNode, Citation, Matter, MatterEvent, MatterStage, Message } from "@/lib/types";

type MatterDocument = { id: string; name: string; status: "ready" | "no_text" | "unsupported" | "failed"; pages: number; unit: "page" | "section" };

const KIND_LABEL: Record<string, string> = { plan: "Plan", legal_paper: "Legal paper", contract: "Contract", docx: "Word document", pdf: "PDF", markdown: "Notes", text: "Text" };
const STATUS_DOT: Record<CaseNode["status"], string> = { confirmed: "bg-emerald-500", proposed: "bg-amber-500", disputed: "bg-red-500" };
const STATUS_TEXT: Record<CaseNode["status"], string> = { confirmed: "Confirmed", proposed: "To confirm", disputed: "Disputed" };

const STAGE_LABEL: Record<MatterStage, string> = { received: "Received", reviewing: "Reviewing", drafting: "Drafting", review: "In review", closed: "Closed" };

/** A date string as "12 Mar 2026", or the text as written when it is not a date this can read. */
function showDate(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** "today", "in 3 days", "2 days ago": how far a date is from today; null when it is not a date. */
function relativeDay(value: string): { text: string; past: boolean; soon: boolean } | null {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  const days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
  if (days === 0) return { text: "today", past: false, soon: true };
  if (days === 1) return { text: "tomorrow", past: false, soon: true };
  if (days === -1) return { text: "yesterday", past: true, soon: false };
  return days > 0 ? { text: `in ${days} days`, past: false, soon: days <= 7 } : { text: `${-days} days ago`, past: true, soon: false };
}

/** Plain text from a document's Markdown, for the small preview on its card. */
const preview = (content: string, title: string) => {
  const text = content.replace(/[#>*_`|\-]+/g, " ").replace(/\s+/g, " ").trim();
  return (text.toLowerCase().startsWith(title.toLowerCase()) ? text.slice(title.length).trim() : text).slice(0, 170);
};

function Section({ title, count, children, defaultOpen = true }: { title: string; count?: number; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-border py-4 last:border-b-0">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <span className="flex-1 text-[13px] font-medium text-foreground">{title}</span>
        {count !== undefined && <span className="text-[12px] text-muted">{count}</span>}
        <ChevronDown className={`size-4 text-muted transition-transform ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  );
}

/** Who and where: the title, the parties, the court, and the matter's status and stage. Always visible, never collapsed. */
function CaseSummary({ matter, analysis, matterId }: { matter: Matter; analysis: CaseAnalysis | null; matterId: string }) {
  const rows: [string, string][] = [
    ["Client", matter.client],
    ["Opposite party", matter.intake?.oppositeParty || analysis?.details?.oppositeParty || ""],
    ["Court", matter.court],
    ["Case type", matter.intake?.caseType || analysis?.details?.caseType || ""],
  ].filter((r): r is [string, string] => Boolean(r[1]?.trim()));
  const urgent = matter.intake?.urgency === "urgent" || matter.intake?.urgency === "soon";
  return (
    <section aria-label="Case summary" className="border-b border-border py-4">
      <h2 className="text-[15px] font-medium leading-snug text-foreground">{matter.title}</h2>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px]">
        <span className="rounded-full border border-border px-2 py-0.5 text-foreground/80">{matter.status}</span>
        {matter.stage && <span className="rounded-full border border-border px-2 py-0.5 text-foreground/80">{STAGE_LABEL[matter.stage]}</span>}
        {urgent && <span className="rounded-full border border-foreground/40 px-2 py-0.5 font-semibold text-foreground">{matter.intake?.urgency === "urgent" ? "Urgent" : "Time-sensitive"}</span>}
      </div>
      {analysis?.ourSide ? (
        <p className="mt-3 rounded-lg border border-border bg-card px-3 py-2 text-[12.5px] text-foreground">
          We act for <span className="font-semibold">{analysis.ourSide.side === "accused" ? "the accused" : "the victim / complainant"}</span>
          {analysis.ourSide.party ? ` (${analysis.ourSide.party})` : ""}
        </p>
      ) : analysis?.mustAskSide ? (
        <Link href={`/matters/${encodeURIComponent(matterId)}`} className="mt-3 block rounded-lg border border-brand/60 bg-highlight px-3 py-2 text-[12.5px] font-medium text-foreground hover:underline">
          Tell us which side we are on: the accused or the victim
        </Link>
      ) : null}
      {rows.length > 0 && (
        <dl className="mt-3 space-y-1">
          {rows.map(([k, v]) => (
            <div key={k} className="flex gap-2 text-[12.5px] leading-snug">
              <dt className="w-[92px] shrink-0 text-muted">{k}</dt>
              <dd className="m-0 min-w-0 flex-1 break-words text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/**
 * The case at a glance, beside the chat: who and where, the dates that matter, what waits for approval, what this chat produced (documents and plans), the papers in the matter, the case
 * knowledge tree, and the sources the answers used. Everything here opens or links to the real thing.
 */
export function CasePanel({
  matterId,
  conversationId,
  messages,
  onOpenSource,
  onOpenDocument,
  onClose,
  width,
}: {
  matterId: string | null;
  conversationId: string | null;
  messages: Message[];
  onOpenSource: (citation: Citation) => void;
  /** Opens one of the matter's papers in the pop-up viewer (at a page, when there is one). */
  onOpenDocument: (doc: { id: string; name: string; page?: number }) => void;
  onClose: () => void;
  width: number;
}) {
  const allArtifacts = useStore((s) => s.artifacts);
  const outputs = useMemo(
    () => allArtifacts.filter((a) => a.conversationId === conversationId).sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0)),
    [allArtifacts, conversationId],
  );

  const [documents, setDocuments] = useState<MatterDocument[] | null>(null);
  const [nodes, setNodes] = useState<CaseNode[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [analysis, setAnalysis] = useState<CaseAnalysis | null>(null);
  const [file, setFile] = useState<{ matter: Matter; events: MatterEvent[] } | null>(null);

  useEffect(() => {
    // The panel is keyed by matter, so each matter starts with fresh state and nothing needs resetting here.
    if (!matterId) return;
    let active = true;
    void fetch(`/api/documents?matterId=${encodeURIComponent(matterId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { documents: [] }))
      .then((d: { documents?: MatterDocument[] }) => active && setDocuments(d.documents ?? []))
      .catch(() => active && setDocuments([]));
    getCaseAnalysis(matterId)
      .then((a) => active && setAnalysis(a))
      .catch(() => undefined);
    getMatterFile(matterId)
      .then((f) => active && setFile(f))
      .catch(() => undefined);
    listCaseNodes(matterId)
      .then((list) => active && setNodes(list))
      .catch(() => {
        if (active) {
          setNodes([]);
          setFailed(true);
        }
      });
    return () => {
      active = false;
    };
  }, [matterId]);

  // The sources the answers in this chat were built from, each once.
  const sources = useMemo(() => {
    const seen = new Map<string, Citation>();
    for (const m of messages) {
      for (const c of m.citations ?? []) {
        const key = c.kind === "document" ? `d:${c.fileId}:${c.page}` : c.kind === "case" ? `t:${c.nodeId}` : `s:${c.title}:${c.section ?? ""}`;
        if (!seen.has(key)) seen.set(key, c);
      }
    }
    return Array.from(seen.values());
  }, [messages]);

  const tree = useMemo(() => {
    const list = nodes ?? [];
    return list
      .filter((n) => n.kind === "section")
      .map((section) => ({ section, items: list.filter((n) => n.parentId === section.id) }))
      .filter((g) => g.items.length > 0);
  }, [nodes]);
  // Dates that matter, soonest first: the next hearing, the deadline and the key dates noted when the case was handed over.
  const keyDates = useMemo(() => {
    const m = file?.matter;
    if (!m) return [];
    const rows: { label: string; date: string }[] = [];
    if (m.nextDate) rows.push({ label: "Next date", date: m.nextDate });
    if (m.intake?.deadline) rows.push({ label: "Deadline", date: m.intake.deadline });
    for (const k of m.intake?.keyDates ?? []) if (k.date) rows.push(k);
    const time = (d: string) => (Number.isNaN(new Date(d).getTime()) ? Infinity : new Date(d).getTime());
    return rows.filter((r, i) => rows.findIndex((o) => o.date === r.date && o.label === r.label) === i).sort((a, b) => time(a.date) - time(b.date));
  }, [file]);
  const awaiting = (file?.events ?? []).filter((e) => e.type === "checkpoint" && e.status === "open");
  const toConfirm = (nodes ?? []).filter((n) => n.kind !== "section" && n.status === "proposed").length;
  const treeCount = (nodes ?? []).filter((n) => n.kind !== "section").length;

  return (
    <aside
      aria-label="Case panel"
      style={{ ["--case-width" as string]: `${width}px` }}
      className="fixed inset-0 z-40 flex min-h-0 flex-col bg-background lg:static lg:z-auto lg:w-[var(--case-width)] lg:shrink-0 lg:border-l lg:border-border"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <p className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">Case panel</p>
        <button type="button" onClick={onClose} aria-label="Close case panel" className="btn-quiet size-8 shrink-0 p-0">
          <X className="size-4" />
        </button>
      </div>

      <div className="soli-chat-scrollbar min-h-0 flex-1 overflow-y-auto px-4">
        {matterId && file && <CaseSummary matter={file.matter} analysis={analysis} matterId={matterId} />}

        {matterId && keyDates.length > 0 && (
          <Section title="Key dates" count={keyDates.length}>
            <ul className="space-y-2">
              {keyDates.map((k, i) => {
                const rel = relativeDay(k.date);
                return (
                  <li key={`${k.label}-${i}`} className="flex items-start gap-2.5">
                    <CalendarClock className={`mt-0.5 size-4 shrink-0 ${rel?.soon ? "text-brand-readable" : "text-muted"}`} strokeWidth={1.75} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-foreground">{k.label}</span>
                      <span className="block text-[12px] text-muted">
                        {showDate(k.date)}
                        {rel && <span className={rel.soon ? "font-medium text-foreground" : undefined}> · {rel.text}</span>}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        {matterId && awaiting.length > 0 && (
          <Section title="Needs your approval" count={awaiting.length}>
            <ul className="space-y-2">
              {awaiting.map((e) => (
                <li key={e.id} className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-brand-readable" strokeWidth={1.75} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] text-foreground">{e.title}</span>
                    {e.body && <span className="block line-clamp-2 text-[12px] text-muted">{e.body}</span>}
                  </span>
                </li>
              ))}
            </ul>
            <Link href={`/matters/${encodeURIComponent(matterId)}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-readable hover:underline">
              Review on the matter page <ExternalLink className="size-3" />
            </Link>
          </Section>
        )}

        <Section title="Outputs" count={outputs.length}>
          {outputs.length === 0 ? (
            <p className="text-[12.5px] leading-relaxed text-muted">Plans, notices and drafts Lirava writes in this chat will appear here.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {outputs.map((a) => (
                <button key={a.id} type="button" onClick={() => setActiveArtifact(a.id)} className="group min-w-0 text-left" title={a.title}>
                  <span className="block h-[88px] overflow-hidden rounded-lg border border-border bg-card p-2 text-[9.5px] leading-[1.35] text-muted transition-colors group-hover:border-brand/50">
                    {preview(a.content, a.title)}
                  </span>
                  <span className="mt-1.5 block truncate text-[12.5px] text-foreground">{a.title}</span>
                  <span className="block truncate text-[11.5px] text-muted">{KIND_LABEL[a.kind] ?? "Document"}</span>
                </button>
              ))}
            </div>
          )}
        </Section>

        {matterId ? (
          <>
            <Section title="Case documents" count={documents?.length}>
              {documents === null ? (
                <p className="text-[12.5px] text-muted">Loading…</p>
              ) : documents.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-muted">No papers in this matter yet. Upload them from the matter page.</p>
              ) : (
                <ul className="space-y-1">
                  {documents.map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => onOpenDocument({ id: d.id, name: d.name })} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-highlight">
                        <FileText className="size-4 shrink-0 text-muted" strokeWidth={1.75} />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{d.name}</span>
                        <span className="shrink-0 text-[11.5px] text-muted">
                          {d.status === "ready" ? `${d.pages} ${d.unit === "page" ? "pg" : "sec"}` : d.status === "no_text" ? "no text" : d.status}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Case knowledge tree" count={nodes === null ? undefined : treeCount}>
              {nodes === null ? (
                <p className="text-[12.5px] text-muted">Loading…</p>
              ) : failed ? (
                <p className="text-[12.5px] text-muted">The tree could not be loaded.</p>
              ) : tree.length === 0 ? (
                <p className="text-[12.5px] leading-relaxed text-muted">The tree is empty. Build it from the matter page so chat answers can use it.</p>
              ) : (
                <div className="space-y-3">
                  {toConfirm > 0 && (
                    <p className="rounded-lg border border-border bg-card px-3 py-2 text-[12px] text-muted">
                      {toConfirm} {toConfirm === 1 ? "item needs" : "items need"} your confirmation. Chat uses only confirmed items.
                    </p>
                  )}
                  {tree.map(({ section, items }) => (
                    <div key={section.id}>
                      <p className="mb-1 flex items-center gap-1.5 text-[11.5px] font-medium uppercase tracking-wide text-muted">
                        <Network className="size-3" /> {section.title}
                      </p>
                      <ul className="space-y-0.5">
                        {items.slice(0, 6).map((n) => (
                          <li key={n.id} className="flex items-start gap-2 rounded-md px-2 py-1" title={`${STATUS_TEXT[n.status]}${n.body ? ` · ${n.body}` : ""}`}>
                            <span className={`mt-[7px] size-1.5 shrink-0 rounded-full ${STATUS_DOT[n.status]}`} />
                            <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-foreground">
                              {n.title}
                              {n.date ? <span className="text-muted"> · {n.date}</span> : null}
                              {n.sources.filter((src) => src.documentId).slice(0, 2).map((src, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => onOpenDocument({ id: src.documentId!, name: src.name ?? "Document", page: src.page })}
                                  className="mt-0.5 flex max-w-full items-center gap-1 truncate text-left text-[11px] text-brand-readable hover:underline"
                                  title={src.quote ? `“${src.quote}”` : undefined}
                                >
                                  <FileText className="size-3 shrink-0" strokeWidth={1.75} />
                                  <span className="truncate">{src.name ?? "Document"}{src.page ? `, p. ${src.page}` : ""}</span>
                                </button>
                              ))}
                            </span>
                          </li>
                        ))}
                        {items.length > 6 && <li className="px-2 text-[11.5px] text-muted">+{items.length - 6} more</li>}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
              <Link href={`/matters/${encodeURIComponent(matterId)}`} className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-readable hover:underline">
                Open the full tree <ExternalLink className="size-3" />
              </Link>
            </Section>
          </>
        ) : (
          <Section title="Case documents and tree">
            <p className="text-[12.5px] leading-relaxed text-muted">
              This chat is not in a matter. Start a chat from a matter to see its papers and case knowledge tree here.
            </p>
          </Section>
        )}

        <Section title="Used in this chat" count={sources.length} defaultOpen={sources.length > 0}>
          {sources.length === 0 ? (
            <p className="text-[12.5px] leading-relaxed text-muted">Statutes, cases and papers behind Lirava&apos;s answers will be listed here.</p>
          ) : (
            <ul className="space-y-1">
              {sources.map((c, i) => (
                <li key={i}>
                  <button type="button" onClick={() => onOpenSource(c)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-highlight">
                    {c.kind === "document" ? <FileText className="size-4 shrink-0 text-muted" strokeWidth={1.75} /> : c.kind === "case" ? <Network className="size-4 shrink-0 text-muted" strokeWidth={1.75} /> : <BookOpen className="size-4 shrink-0 text-muted" strokeWidth={1.75} />}
                    <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{c.kind === "document" ? c.name : c.title}</span>
                    <span className="shrink-0 text-[11.5px] text-muted">{c.kind === "document" ? `p. ${c.page}` : c.section ?? ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <p className="flex items-center gap-1.5 pb-5 pt-2 text-[11.5px] text-muted">
          <ScrollText className="size-3.5" /> Check every source against the original before relying on it.
        </p>
      </div>
    </aside>
  );
}
