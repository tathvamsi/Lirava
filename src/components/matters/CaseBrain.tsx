"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Check, FileText, Link2, Maximize2, Network, Plus, Sparkles, Trash2, X } from "lucide-react";
import { addCaseNode, deleteCaseNode, editCaseNode, importCaseNodesFromPapers, listCaseNodes, researchArguments } from "@/app/actions";
import type { CaseNode, CaseNodeInput, CaseNodeKind, CaseNodeRelation, CaseNodeStatus } from "@/lib/types";
import type { ViewedDocument } from "./../chat/DocumentViewer";
import CaseMap, { MapLegend } from "./CaseMap";
import { ArgumentTree, CaseList } from "./CaseViews";

// Opened on demand, so it is not part of the matter page's first load.
const DocumentViewer = dynamic(() => import("../chat/DocumentViewer").then((m) => m.DocumentViewer), { ssr: false });

const KIND_LABEL: Record<CaseNodeKind, string> = {
  section: "Section",
  party: "Party",
  fact: "Fact",
  event: "Event",
  issue: "Issue",
  law: "Law",
  argument: "Argument",
  allegation: "Allegation",
  evidence: "Evidence",
  question: "Question",
  note: "Note",
};

/** What a lawyer is most likely adding under each starting section. */
const KINDS_FOR: Record<string, CaseNodeKind[]> = {
  Parties: ["party", "note"],
  Facts: ["fact", "note"],
  Allegations: ["allegation", "note"],
  Chronology: ["event", "note"],
  Issues: ["issue", "note"],
  "Law and authorities": ["law", "note"],
  Arguments: ["argument", "note"],
  "Evidence and documents": ["evidence", "note"],
  "Open questions": ["question", "note"],
};

const STATUS_STYLE: Record<CaseNodeStatus, string> = {
  proposed: "bg-amber-500/10 text-amber-300",
  confirmed: "bg-emerald-500/10 text-emerald-300",
  disputed: "bg-red-500/10 text-red-300",
};

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * The matter's case knowledge tree: the lawyer adds facts, issues, law and arguments under the standard sections, links them
 * (supports, contradicts, cites), and confirms or disputes what was read from the papers.
 */
/** `refreshKey` changing reloads the items in place: the open map, the selection and any typing in progress are kept. */
export default function CaseBrain({
  matterId,
  title = "This case",
  refreshKey = 0,
  variant = "card",
  onOpenDocument,
}: {
  matterId: string;
  title?: string;
  refreshKey?: number;
  /** "card": a small preview that expands full screen (the matter page). "panel": the map fills the space it is given (the chat's side panel). */
  variant?: "card" | "panel";
  /** Where a source's page opens. Defaults to a viewer over this component. */
  onOpenDocument?: (doc: ViewedDocument) => void;
}) {
  const [viewingHere, setViewing] = useState<ViewedDocument | null>(null);
  const viewing = onOpenDocument ? null : viewingHere;
  const openDoc = onOpenDocument ?? setViewing;
  const [adding, setAdding] = useState(false);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [allNodes, setNodes] = useState<CaseNode[] | null>(null);
  // The privileged client's-account section is only shown once something is in it, so a case with no client instructions has no empty box.
  const nodes = useMemo(() => {
    if (!allNodes) return allNodes;
    const empty = new Set(allNodes.filter((n) => n.kind === "section" && n.title.startsWith("Client's account") && !allNodes.some((c) => c.parentId === n.id)).map((n) => n.id));
    return empty.size ? allNodes.filter((n) => !empty.has(n.id)) : allNodes;
  }, [allNodes]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [researching, setResearching] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | CaseNodeStatus>("all");
  // The list is the way in: it reads best. The argument tree shows how well the case stands; the map is the overview.
  const [view, setView] = useState<"list" | "arguments" | "map">("list");

  useEffect(() => {
    let active = true;
    void listCaseNodes(matterId)
      .then((next) => {
        if (!active) return;
        setNodes(next);
        setError(null);
      })
      .catch(() => active && setError("We could not load the case tree. Please refresh the page."));
    return () => {
      active = false;
    };
  }, [matterId, refreshKey]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !viewing && setExpanded(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded, viewing]);

  const byId = useMemo(() => new Map((nodes ?? []).map((n) => [n.id, n])), [nodes]);
  const proposed = (nodes ?? []).filter((n) => n.status === "proposed").length;
  const total = (nodes ?? []).filter((n) => n.kind !== "section").length;
  const selected = selectedId ? byId.get(selectedId) ?? null : null;
  const matterTitle = title;

  async function run<T>(work: () => Promise<T>, failure: string): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await work();
    } catch {
      setError(failure);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const replace = (next: CaseNode) => setNodes((cur) => (cur ?? []).map((n) => (n.id === next.id ? next : n)));

  async function readPapers() {
    const result = await run(() => importCaseNodesFromPapers(matterId), "We could not read the papers into the tree. Please try again.");
    if (!result) return;
    setNodes(result.nodes);
    setNote(result.added ? `${result.added} item${result.added === 1 ? "" : "s"} added from the papers. Confirm or dispute each one.` : "Nothing new to add. Add items yourself, or upload papers so the case file can read them.");
  }

  /** The research agent links the arguments to what backs them. It also runs by itself after papers are read; this is for asking again. */
  async function research() {
    setResearching(true);
    setError(null);
    try {
      const result = await researchArguments(matterId, true);
      setNodes(result.nodes);
      const bits = [
        result.drafted ? `drafted ${result.drafted} new ${result.drafted === 1 ? "argument" : "arguments"} to review` : "",
        result.linked ? `added ${result.linked} ${result.linked === 1 ? "link" : "links"}` : "",
        result.law ? `found ${result.law} law ${result.law === 1 ? "item" : "items"} to review` : "",
      ].filter(Boolean);
      setNote(
        result.needsSide
          ? "Say which side we act for first (on the matter page), and Lirava will draft the arguments for it."
          : bits.length
            ? `Lirava ${bits.join(", ")}.`
            : "Nothing new to add. The arguments already cover what the case shows.",
      );
    } catch {
      setError("The research agent could not finish. Please try again.");
    } finally {
      setResearching(false);
    }
  }

  const edit = (node: CaseNode) => async (input: CaseNodeInput) => {
    const next = await run(() => editCaseNode(matterId, node.id, input), "We could not save that change.");
    if (next) replace(next);
  };
  const remove = (node: CaseNode) => async () => {
    const next = await run(() => deleteCaseNode(matterId, node.id), "We could not delete that item.");
    if (next) {
      setNodes(next);
      setSelectedId(null);
    }
  };
  const itemsOf = (sectionId: string) => (nodes ?? []).filter((n) => n.parentId === sectionId);

  const detail = (
    <>
              {!selected && (
                <div className="space-y-4">
                  <p className="text-[13.5px] text-foreground/70">Pick an item to see its details, sources and links here.</p>
                  {/* The colour key only explains the map, so it shows on the Map tab alone. */}
                  {view === "map" && <MapLegend />}
                </div>
              )}
              {selected && selected.kind === "section" && (
                <div className="space-y-3">
                  <h3 className="font-serif text-xl">{selected.title}</h3>
                  {itemsOf(selected.id).length === 0 && <p className="text-[13px] text-foreground/55">Nothing here yet.</p>}
                  <ul className="space-y-1">
                    {itemsOf(selected.id).filter((n) => filter === "all" || n.status === filter).map((n) => (
                      <li key={n.id}>
                        <button type="button" onClick={() => setSelectedId(n.id)} className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[13.5px] hover:bg-highlight">
                          <span className="min-w-0 flex-1">{n.title}</span>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${STATUS_STYLE[n.status]}`}>{n.status}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <AddNode
                    key={selected.id}
                    kinds={KINDS_FOR[selected.title] ?? ["note"]}
                    busy={busy}
                    onAdd={async (input) => {
                      const next = await run(() => addCaseNode(matterId, { ...input, parentId: selected.id }), "We could not add that item.");
                      if (next) setNodes((cur) => [...(cur ?? []), next]);
                      return Boolean(next);
                    }}
                  />
                </div>
              )}
              {selected && selected.kind !== "section" && (
                <div className="space-y-3">
                  <button type="button" onClick={() => setSelectedId(selected.parentId)} className="text-[12.5px] text-brand-readable hover:underline">
                    ← {byId.get(selected.parentId ?? "")?.title ?? "Back"}
                  </button>
                  <NodeRow key={selected.id} defaultOpen node={selected} all={nodes ?? []} byId={byId} busy={busy} onOpenDocument={openDoc} onChange={edit(selected)} onDelete={remove(selected)} />
                </div>
              )}
            
    </>
  );

  const viewBar = (
    <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
      <div role="tablist" aria-label="View" className="flex gap-1">
        {([["list", "List"], ["arguments", "Arguments"], ["map", "Map"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`h-8 rounded-lg px-3 text-[12.5px] transition-colors ${view === id ? "bg-highlight font-medium text-foreground" : "text-muted hover:text-foreground"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="field ml-auto h-8 text-[12px]">
        <option value="all">All items</option>
        <option value="proposed">To review{proposed ? ` (${proposed})` : ""}</option>
        <option value="confirmed">Confirmed</option>
        <option value="disputed">Disputed</option>
      </select>
    </div>
  );

  /** The chosen view, filling the space it is given. */
  const viewBody = (small: boolean, onPick: (id: string) => void) =>
    nodes === null ? null : view === "map" ? (
      <CaseMap small={small} storageKey={`lirava.map.${matterId}`} title={matterTitle} nodes={nodes} selectedId={selectedId} onSelect={onPick} filter={filter} />
    ) : (
      <div className="soli-chat-scrollbar absolute inset-0 overflow-y-auto">
        {view === "list" ? (
          <CaseList nodes={nodes} filter={filter} selectedId={selectedId} onSelect={onPick} onOpenDocument={openDoc} onFilter={setFilter} onShowArguments={() => setView("arguments")} />
        ) : (
          <ArgumentTree nodes={nodes} selectedId={selectedId} busy={busy} researching={researching} onResearch={() => void research()} onSelect={onPick} onOpenDocument={openDoc} onLink={async (node, links) => edit(node)({ links })} />
        )}
      </div>
    );

  const expandedView = nodes === null ? null : (

        <div role="dialog" aria-modal="true" aria-label="Case tree" className="fixed inset-0 z-50 flex flex-col bg-background">
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
            <h2 className="flex items-center gap-2 font-serif text-xl tracking-[-0.03em]">
              <Network className="size-5 text-brand" /> Case tree
            </h2>
            <span className="text-[12.5px] text-foreground/55">{total} items{proposed ? ` · ${proposed} to review` : ""}</span>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy} onClick={() => void readPapers()} className="btn-secondary inline-flex h-9 items-center gap-2 px-3 text-[12px]">
                <Sparkles className="size-3.5" /> Read from papers
              </button>
              <button type="button" onClick={() => setExpanded(false)} aria-label="Close" className="btn-quiet size-9 p-0">
                <X className="size-4" />
              </button>
            </div>
          </div>
          {error && <p role="alert" className="px-5 pt-3 text-[13px] text-red-300">{error}</p>}
          {note && <p role="status" className="mx-5 mt-3 rounded-xl bg-highlight px-4 py-3 text-[13px] text-foreground/80">{note}</p>}

          <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-none">
            <div className="flex min-h-0 min-w-0 flex-col border-b border-border lg:border-r lg:border-b-0">
              {viewBar}
              <div className="relative min-h-0 flex-1">{viewBody(false, setSelectedId)}</div>
            </div>
            <aside aria-label="Details" className="soli-chat-scrollbar min-h-0 overflow-y-auto p-5">
              {detail}
            </aside>
          </div>
        </div>
      
  );

  if (variant === "panel") {
    const sections = (nodes ?? []).filter((n) => n.kind === "section").sort((a, b) => a.position - b.position);
    const target = sections.find((x) => x.id === addTo) ?? sections[0] ?? null;
    return (
      <section aria-label="Case tree" className="relative flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2 px-4 py-3">
          <p className="min-w-0 flex-1 truncate text-[12.5px] text-foreground/60">
            {nodes === null ? "Loading…" : total === 0 ? "Nothing here yet." : `${total} ${total === 1 ? "item" : "items"}${proposed ? ` · ${proposed} to review` : ""}`}
          </p>
          <button type="button" disabled={nodes === null || sections.length === 0} onClick={() => { setSelectedId(null); setAdding(true); }} className="btn-primary inline-flex h-8 items-center gap-1.5 px-3 text-[12px]">
            <Plus className="size-3.5" /> Add
          </button>
          <button type="button" onClick={() => setExpanded(true)} disabled={nodes === null} aria-label="Open full screen" title="Full screen" className="btn-quiet size-8 p-0">
            <Maximize2 className="size-4" />
          </button>
        </div>
        {error && <p role="alert" className="px-4 pb-2 text-[13px] text-red-300">{error}</p>}
        {note && <p role="status" className="mx-4 mb-2 rounded-xl bg-highlight px-3 py-2 text-[12.5px] text-foreground/80">{note}</p>}
        {viewBar}
        <div className="relative min-h-0 flex-1">
          {viewBody(true, (id) => { setAdding(false); setSelectedId(id); })}
          {(selected || adding) && (
            <div className="soli-chat-scrollbar absolute inset-x-0 bottom-0 z-10 max-h-[62%] overflow-y-auto rounded-t-2xl border-t border-border bg-background p-4 shadow-elevated">
              <button type="button" onClick={() => { setSelectedId(null); setAdding(false); }} aria-label="Close" className="btn-quiet absolute right-2 top-2 size-8 p-0">
                <X className="size-4" />
              </button>
              {adding ? (
                <div className="space-y-3 pr-8">
                  <h3 className="font-serif text-lg">Add to the case</h3>
                  <label className="block text-[12.5px] text-muted">
                    Where does it belong?
                    <select value={target?.id ?? ""} onChange={(e) => setAddTo(e.target.value)} className="field mt-1 h-9 w-full text-[13px]">
                      {sections.map((x) => (
                        <option key={x.id} value={x.id}>{x.title}</option>
                      ))}
                    </select>
                  </label>
                  {target && (
                    <AddNode
                      key={target.id}
                      defaultOpen
                      kinds={KINDS_FOR[target.title] ?? ["note"]}
                      busy={busy}
                      onAdd={async (input) => {
                        const next = await run(() => addCaseNode(matterId, { ...input, parentId: target.id }), "We could not add that item.");
                        if (next) {
                          setNodes((cur) => [...(cur ?? []), next]);
                          setAdding(false);
                          setSelectedId(next.id);
                        }
                        return Boolean(next);
                      }}
                    />
                  )}
                </div>
              ) : (
                detail
              )}
            </div>
          )}
        </div>
        {expanded && nodes !== null && expandedView}
        {viewing && <DocumentViewer key={`${viewing.id}-${viewing.page ?? 0}`} doc={viewing} onClose={() => setViewing(null)} />}
      </section>
    );
  }

  return (
    <section aria-label="Case tree" className="mt-0">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-2xl tracking-[-0.03em]">
            <Network className="size-5 text-brand" /> Case tree
          </h2>
          <p className="mt-1 text-[13px] text-foreground/55">
            {nodes === null ? "Loading…" : total === 0 ? "Nothing here yet." : `${total} ${total === 1 ? "item" : "items"}${proposed ? ` · ${proposed} to review` : ""}`}
          </p>
        </div>
        <button type="button" onClick={() => setExpanded(true)} disabled={nodes === null} className="btn-secondary inline-flex h-9 items-center gap-2 px-3 text-[12px]">
          <Maximize2 className="size-3.5" /> Expand
        </button>
      </div>

      {error && <p role="alert" className="mt-4 text-[13px] text-red-300">{error}</p>}

      {nodes !== null && (
        <div className="surface mt-4 aspect-[1200/820] overflow-hidden p-1">
          <CaseMap
            key={expanded ? "open" : "closed"}
            storageKey={`lirava.map.${matterId}`}
            title={matterTitle}
            nodes={nodes}
            onSelect={(id) => {
              setSelectedId(id);
              setView("map");
              setExpanded(true);
            }}
            compact
          />
        </div>
      )}

      {expanded && nodes !== null && expandedView}
      {viewing && <DocumentViewer key={`${viewing.id}-${viewing.page ?? 0}`} doc={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

function NodeRow({
  node,
  all,
  byId,
  busy,
  defaultOpen = false,
  onOpenDocument,
  onChange,
  onDelete,
}: {
  defaultOpen?: boolean;
  node: CaseNode;
  all: CaseNode[];
  byId: Map<string, CaseNode>;
  busy: boolean;
  onOpenDocument: (doc: ViewedDocument) => void;
  onChange: (input: CaseNodeInput) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(node.title);
  const [body, setBody] = useState(node.body);
  const [linkTo, setLinkTo] = useState("");
  const [relation, setRelation] = useState<CaseNodeRelation>("supports");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const targets = all.filter((n) => n.kind !== "section" && n.id !== node.id);

  return (
    <div className="rounded-lg border border-border bg-card/50 p-3">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => setOpen(!open)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <span className="mr-2 text-[11px] uppercase tracking-wide text-foreground/40">{KIND_LABEL[node.kind]}</span>
          {node.date && <span className="mr-2 text-[12px] text-foreground/55">{formatDate(node.date)}</span>}
          <span className="text-[14px] text-foreground">{node.title}</span>
        </button>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${STATUS_STYLE[node.status]}`}>{node.status}</span>
      </div>

      {node.links.length > 0 && (
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-foreground/55">
          <Link2 className="size-3.5" />
          {node.links.map((l) => (
            <span key={`${l.to}-${l.relation}`} className="inline-flex items-center gap-1">
              {l.relation} <em className="not-italic text-foreground/75">{byId.get(l.to)?.title ?? "(removed)"}</em>
              <button type="button" aria-label="Remove link" disabled={busy} onClick={() => void onChange({ links: node.links.filter((x) => x !== l) })} className="text-foreground/35 hover:text-foreground">
                <X className="size-3" />
              </button>
            </span>
          ))}
        </p>
      )}

      {open && (
        <div className="mt-3 space-y-3 border-t border-border pt-3 text-[13px]">
          {editing ? (
            <div className="grid gap-2">
              <input className="field h-9 w-full" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
              <textarea className="field min-h-20 w-full py-2" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Details" placeholder="Details" />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || !title.trim()}
                  onClick={async () => {
                    await onChange({ title, body });
                    setEditing(false);
                  }}
                  className="btn-primary h-8 px-3 text-[12px]"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTitle(node.title);
                    setBody(node.body);
                    setEditing(false);
                  }}
                  className="btn-quiet h-8 px-3 text-[12px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            node.body && <p className="whitespace-pre-wrap text-foreground/75">{node.body}</p>
          )}

          {node.sources.map((s, i) => (
            <blockquote key={i} className="border-l-2 border-border pl-3 text-foreground/65">
              {s.quote && <p>“{s.quote}”</p>}
              {s.documentId ? (
                <button
                  type="button"
                  onClick={() => onOpenDocument({ id: s.documentId!, name: s.name ?? "Document", page: s.page })}
                  className="mt-1 inline-flex items-center gap-1 text-[12px] text-brand-readable hover:underline"
                >
                  <FileText className="size-3" />
                  {s.name ?? "Document"}
                  {s.page ? `, page ${s.page}` : ""}
                </button>
              ) : (
                <p className="mt-1 inline-flex items-center gap-1 text-[12px] text-foreground/45">
                  <FileText className="size-3" />
                  {s.name ?? "Document"}
                  {s.page ? `, page ${s.page}` : ""}
                </p>
              )}
            </blockquote>
          ))}

          <div className="flex flex-wrap items-center gap-2">
            {node.status !== "confirmed" && (
              <button type="button" disabled={busy} onClick={() => void onChange({ status: "confirmed" })} className="btn-secondary inline-flex h-8 items-center gap-1 px-3 text-[12px]">
                <Check className="size-3.5" />
                Confirm
              </button>
            )}
            {node.status !== "disputed" && (
              <button type="button" disabled={busy} onClick={() => void onChange({ status: "disputed" })} className="btn-quiet h-8 px-3 text-[12px]">
                Dispute
              </button>
            )}
            {!editing && (
              <button type="button" onClick={() => setEditing(true)} className="btn-quiet h-8 px-3 text-[12px]">
                Edit
              </button>
            )}
            {confirmDelete ? (
              <span className="inline-flex items-center gap-2 text-[12px] text-red-300">
                Delete this and anything under it?
                <button type="button" disabled={busy} onClick={() => void onDelete()} className="rounded-md bg-red-500/90 px-2 py-1 text-white">
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="btn-quiet px-2 py-1">
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className="btn-quiet inline-flex h-8 items-center gap-1 px-3 text-[12px] text-red-300">
                <Trash2 className="size-3.5" />
                Delete
              </button>
            )}
          </div>

          {targets.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Relation" className="field h-8 text-[12px]" value={relation} onChange={(e) => setRelation(e.target.value as CaseNodeRelation)}>
                <option value="supports">supports</option>
                <option value="contradicts">contradicts</option>
                <option value="cites">cites</option>
              </select>
              <select aria-label="Link to" className="field h-8 max-w-64 text-[12px]" value={linkTo} onChange={(e) => setLinkTo(e.target.value)}>
                <option value="">Link to…</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {KIND_LABEL[t.kind]}: {t.title.slice(0, 60)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !linkTo}
                onClick={async () => {
                  await onChange({ links: [...node.links, { to: linkTo, relation }] });
                  setLinkTo("");
                }}
                className="btn-secondary h-8 px-3 text-[12px]"
              >
                Add link
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AddNode({
  kinds,
  busy,
  onAdd,
  defaultOpen = false,
}: {
  defaultOpen?: boolean;
  kinds: CaseNodeKind[];
  busy: boolean;
  onAdd: (input: CaseNodeInput) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [kind, setKind] = useState<CaseNodeKind>(kinds[0]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [date, setDate] = useState("");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-quiet inline-flex h-8 items-center gap-1.5 px-2 text-[12px]">
        <Plus className="size-3.5" /> Add
      </button>
    );
  }
  return (
    <form
      className="grid gap-2 rounded-lg border border-dashed border-border p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        const ok = await onAdd({ kind, title, body, date: kind === "event" && date ? date : null });
        if (ok) {
          setTitle("");
          setBody("");
          setDate("");
          setOpen(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        {kinds.length > 1 && (
          <select aria-label="Kind" className="field h-9 text-[12px]" value={kind} onChange={(e) => setKind(e.target.value as CaseNodeKind)}>
            {kinds.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        )}
        <input autoFocus className="field h-9 min-w-0 flex-1" placeholder={`${KIND_LABEL[kind]}: say it in one line`} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
        {kind === "event" && <input type="date" className="field h-9" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" />}
      </div>
      <textarea className="field min-h-16 w-full py-2" placeholder="Details, if any" value={body} onChange={(e) => setBody(e.target.value)} aria-label="Details" />
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !title.trim()} className="btn-primary h-8 px-3 text-[12px]">
          Add to tree
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-quiet h-8 px-3 text-[12px]">
          Cancel
        </button>
      </div>
    </form>
  );
}
