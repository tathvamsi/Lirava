"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Loader2, Plus, Sparkles } from "lucide-react";
import type { CaseNode, CaseNodeKind, CaseNodeRelation, CaseNodeStatus } from "@/lib/types";
import { KIND_COLOR } from "./CaseMap";

type Doc = { id: string; name: string; page?: number };
type Filter = "all" | CaseNodeStatus;

const STATUS_STYLE: Record<CaseNodeStatus, string> = {
  proposed: "bg-amber-500/10 text-amber-300",
  confirmed: "bg-emerald-500/10 text-emerald-300",
  disputed: "bg-red-500/10 text-red-300",
};
const STATUS_LABEL: Record<CaseNodeStatus, string> = { proposed: "To review", confirmed: "Confirmed", disputed: "Disputed" };
const KIND_LABEL: Record<CaseNodeKind, string> = { section: "Section", party: "Party", fact: "Fact", event: "Event", issue: "Issue", law: "Law", argument: "Argument", allegation: "Allegation", evidence: "Evidence", question: "Question", note: "Note" };
const RELATION_STYLE: Record<CaseNodeRelation, string> = { supports: "text-emerald-300", contradicts: "text-red-300", cites: "text-foreground/60" };
const RELATION_LABEL: Record<CaseNodeRelation, string> = { supports: "Supports", contradicts: "Against", cites: "Cites" };

const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The pages of the papers an item was read from; each opens the paper at that page. */
function Sources({ node, onOpenDocument }: { node: CaseNode; onOpenDocument: (doc: Doc) => void }) {
  const list = node.sources.filter((s) => s.documentId);
  if (!list.length) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {list.slice(0, 2).map((s, i) => (
        <button
          key={i}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDocument({ id: s.documentId!, name: s.name ?? "Document", page: s.page });
          }}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-foreground/65 hover:border-brand/50 hover:text-foreground"
          title={s.quote ? `“${s.quote}”` : undefined}
        >
          <FileText className="size-3 shrink-0" strokeWidth={1.75} />
          <span className="truncate">{s.name ?? "Document"}{s.page ? `, p. ${s.page}` : ""}</span>
        </button>
      ))}
      {list.length > 2 && <span className="text-[11px] text-foreground/50">+{list.length - 2} more</span>}
    </span>
  );
}

/** One item, written out in full. Clicking it opens its details. */
function Row({ node, selected, onSelect, onOpenDocument, tag, showBody = false }: { node: CaseNode; selected: boolean; onSelect: (id: string) => void; onOpenDocument: (doc: Doc) => void; tag?: { text: string; className: string }; showBody?: boolean }) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={() => onSelect(node.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(node.id);
        }
      }}
      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-1 focus-visible:ring-brand ${selected ? "bg-highlight" : "hover:bg-highlight/60"}`}
    >
      <span className="mt-[7px] size-2.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[node.kind] }} aria-hidden />
      <span className="min-w-0 flex-1">
        {(node.date || tag) && (
          <span className="mb-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px]">
            {tag && <span className={`font-medium ${tag.className}`}>{tag.text}</span>}
            {node.date && <span className="text-foreground/55">{formatDate(node.date)}</span>}
          </span>
        )}
        <span className="block text-[13.5px] leading-snug text-foreground">{node.title}</span>
        {showBody && node.body && <span className="mt-1 block text-[12.5px] leading-snug text-foreground/65">{node.body}</span>}
        <Sources node={node} onOpenDocument={onOpenDocument} />
      </span>
      <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] ${STATUS_STYLE[node.status]}`}>{STATUS_LABEL[node.status]}</span>
    </div>
  );
}

const matches = (n: CaseNode, filter: Filter) => filter === "all" || n.status === filter;

// ---------------- Sub-sections ----------------

type Group = { label: string; items: CaseNode[] };

/** Which kind of person a party is, from the role the papers gave them. */
function partyGroup(role: string): string {
  const r = role.toLowerCase();
  if (/^client\b|our client/.test(r)) return "Our client";
  if (/accused|defendant|respondent|offender|\ba-?\d+\b/.test(r)) return "Accused and opposite party";
  if (/witness|\bpw-?\d|\bdw-?\d|panch|eye ?witness/.test(r)) return "Witnesses";
  if (/victim|deceased|complainant|informant|plaintiff|petitioner|claimant|injured/.test(r)) return "Victim and complainant";
  if (/police|officer|investigat|inspector|constable|\bsho\b|doctor|expert|magistrate|judge|prosecutor|counsel|advocate|clerk/.test(r)) return "Officials and experts";
  return "Others";
}
const PARTY_ORDER = ["Our client", "Accused and opposite party", "Victim and complainant", "Witnesses", "Officials and experts", "Others"];

const monthLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const byDate = (a: CaseNode, b: CaseNode) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.position - b.position;

/** The act a law item belongs to: "Bharatiya Nagarik Suraksha Sanhita, 2023, section 173: ..." gives the part before ", section". */
const actOf = (title: string) => (title.split(/,?\s+sections?\s/i)[0] || "Other law").trim();

/**
 * Splits one section's items into labelled sub-sections, where the items give something real to split on: people by role, facts,
 * allegations and evidence by the paper they came from, dates by month, law by Act, arguments by who drafted them. A section with
 * only one group is returned with no label, so a short list is not cluttered with headings.
 */
export function subsections(sectionTitle: string, items: CaseNode[]): Group[] {
  const bucket = (keyOf: (n: CaseNode) => string, order?: string[]): Group[] => {
    const map = new Map<string, CaseNode[]>();
    for (const n of items) {
      const k = keyOf(n);
      (map.get(k) ?? map.set(k, []).get(k)!).push(n);
    }
    const labels = Array.from(map.keys());
    if (order) labels.sort((a, b) => (order.indexOf(a) === -1 ? 99 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 99 : order.indexOf(b)));
    return labels.map((label) => ({ label, items: map.get(label)! }));
  };
  const fromPaper = (n: CaseNode) => n.sources.find((x) => x.name)?.name ?? "Added by you";
  let groups: Group[];
  switch (sectionTitle) {
    case "Parties":
      groups = bucket((n) => partyGroup(n.body), PARTY_ORDER);
      break;
    case "Facts":
    case "Allegations":
    case "Evidence and documents":
      groups = bucket(fromPaper).sort((a, b) => (a.label === "Added by you" ? 1 : 0) - (b.label === "Added by you" ? 1 : 0));
      break;
    case "Chronology": {
      const sorted = [...items].sort(byDate);
      const map = new Map<string, CaseNode[]>();
      for (const n of sorted) {
        const k = n.date ? monthLabel(n.date) : "No date";
        (map.get(k) ?? map.set(k, []).get(k)!).push(n);
      }
      groups = Array.from(map, ([label, list]) => ({ label, items: list }));
      break;
    }
    case "Law and authorities":
      groups = bucket((n) => actOf(n.title));
      break;
    case "Arguments":
      groups = bucket((n) => (n.origin === "research" && n.status === "proposed" ? "Drafted by Lirava, to review" : n.status === "disputed" ? "Disputed" : "Confirmed and yours"), ["Drafted by Lirava, to review", "Confirmed and yours", "Disputed"]);
      break;
    default:
      groups = [{ label: "", items }];
  }
  return groups.length <= 1 ? [{ label: "", items: groups[0]?.items ?? items }] : groups;
}

/** Everything on the case, grouped by section, with each item written out in full. The place to read and review the case. */
export function CaseList({
  nodes,
  filter,
  selectedId,
  onSelect,
  onOpenDocument,
  onFilter,
  onShowArguments,
}: {
  nodes: CaseNode[];
  filter: Filter;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDocument: (doc: Doc) => void;
  onFilter: (filter: Filter) => void;
  onShowArguments: () => void;
}) {
  const sections = useMemo(() => nodes.filter((n) => n.kind === "section").sort((a, b) => a.position - b.position), [nodes]);
  // Which page we are on: the overview, a section, or a sub-section of it. Each is its own page with a way back.
  const [page, setPage] = useState<{ sectionId: string; group: string | null } | null>(null);
  const toReview = nodes.filter((n) => n.kind !== "section" && n.status === "proposed").length;
  const disputed = nodes.filter((n) => n.kind !== "section" && n.status === "disputed").length;
  const unsupported = useMemo(() => unsupportedArguments(nodes).length, [nodes]);
  const itemsOf = (sectionId: string) => nodes.filter((n) => n.parentId === sectionId && matches(n, filter)).sort((a, b) => a.position - b.position);
  const section = page ? sections.find((x) => x.id === page.sectionId) : undefined;

  const back = (to: () => void, label: string) => (
    <button type="button" onClick={to} className="mb-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] text-foreground/65 hover:bg-highlight/60 hover:text-foreground">
      <ChevronLeft className="size-4" /> {label}
    </button>
  );

  // A sub-section page: just its items.
  if (page && section && page.group !== null) {
    const group = subsections(section.title, itemsOf(section.id)).find((g) => g.label === page.group);
    return (
      <div className="p-3">
        {back(() => setPage({ sectionId: section.id, group: null }), section.title)}
        <h3 className="px-2.5 pb-1 font-serif text-[18px]">{page.group}</h3>
        {(group?.items ?? []).map((n) => (
          <Row key={n.id} node={n} selected={selectedId === n.id} onSelect={onSelect} onOpenDocument={onOpenDocument} />
        ))}
        {!group?.items.length && <p className="px-2.5 py-4 text-[12.5px] text-foreground/45">Nothing here yet.</p>}
      </div>
    );
  }

  // A section page: its sub-sections as cards, or its items directly when there is nothing to split.
  if (page && section) {
    const items = itemsOf(section.id);
    const groups = subsections(section.title, items);
    return (
      <div className="p-3">
        {back(() => setPage(null), "All sections")}
        <h3 className="px-2.5 pb-2 font-serif text-[18px]">{section.title}</h3>
        {items.length === 0 && <p className="px-2.5 py-4 text-[12.5px] text-foreground/45">{filter === "all" ? "Nothing here yet." : "Nothing matches this filter."}</p>}
        {groups.length === 1 && !groups[0].label
          ? items.map((n) => <Row key={n.id} node={n} selected={selectedId === n.id} onSelect={onSelect} onOpenDocument={onOpenDocument} />)
          : groups.map((g) => (
              <button key={g.label} type="button" onClick={() => setPage({ sectionId: section.id, group: g.label })} className="mb-1.5 flex w-full items-center gap-2 rounded-xl border border-border px-3 py-2.5 text-left hover:border-brand/50 hover:bg-highlight/40">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px]">{g.label}</span>
                  <span className="block truncate text-[12px] text-foreground/50">{g.items.slice(0, 2).map((n) => n.title).join(" · ")}</span>
                </span>
                <span className="text-[12px] text-foreground/50">{g.items.length}</span>
                <ChevronRight className="size-4 text-foreground/40" />
              </button>
            ))}
      </div>
    );
  }

  // The overview: one card per section.
  return (
    <div className="p-3">
      {(toReview > 0 || disputed > 0 || unsupported > 0) && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-foreground/55">Needs a look:</span>
          {toReview > 0 && (
            <button type="button" onClick={() => onFilter(filter === "proposed" ? "all" : "proposed")} className={`rounded-full border px-2.5 py-1 ${filter === "proposed" ? "border-amber-400/70 text-amber-300" : "border-border text-foreground/80 hover:border-amber-400/50"}`}>
              {toReview} to review
            </button>
          )}
          {disputed > 0 && (
            <button type="button" onClick={() => onFilter(filter === "disputed" ? "all" : "disputed")} className={`rounded-full border px-2.5 py-1 ${filter === "disputed" ? "border-red-400/70 text-red-300" : "border-border text-foreground/80 hover:border-red-400/50"}`}>
              {disputed} disputed
            </button>
          )}
          {unsupported > 0 && (
            <button type="button" onClick={onShowArguments} className="rounded-full border border-border px-2.5 py-1 text-foreground/80 hover:border-brand/50">
              {unsupported} {unsupported === 1 ? "argument has" : "arguments have"} nothing backing {unsupported === 1 ? "it" : "them"}
            </button>
          )}
        </div>
      )}
      {sections.map((sec) => {
        const items = itemsOf(sec.id);
        const labels = subsections(sec.title, items).map((g) => g.label).filter(Boolean);
        return (
          <button key={sec.id} type="button" onClick={() => setPage({ sectionId: sec.id, group: null })} className="mb-2 flex w-full items-center gap-3 rounded-xl border border-border px-3.5 py-3 text-left hover:border-brand/50 hover:bg-highlight/40">
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-[16px]">{sec.title}</span>
              <span className="block truncate text-[12px] text-foreground/50">{items.length === 0 ? "Nothing here yet" : labels.length ? labels.join(" · ") : items.slice(0, 2).map((n) => n.title).join(" · ")}</span>
            </span>
            <span className="text-[13px] text-foreground/60">{items.length}</span>
            <ChevronRight className="size-4 text-foreground/40" />
          </button>
        );
      })}
    </div>
  );
}

// ---------------- Argument tree ----------------

type Edge = { node: CaseNode; relation: CaseNodeRelation };

/** Everything tied to an item by a link, in either direction. */
function edgesOf(item: CaseNode, nodes: CaseNode[]): Edge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: Edge[] = item.links.flatMap((l) => {
    const node = byId.get(l.to);
    return node ? [{ node, relation: l.relation }] : [];
  });
  const incoming: Edge[] = nodes.filter((n) => n.id !== item.id && n.links.some((l) => l.to === item.id)).map((n) => ({ node: n, relation: n.links.find((l) => l.to === item.id)!.relation }));
  const seen = new Set<string>();
  return [...out, ...incoming].filter((e) => (seen.has(e.node.id) ? false : (seen.add(e.node.id), true)));
}

/** Arguments with nothing supporting them: the weak spots to fix first. */
function unsupportedArguments(nodes: CaseNode[]): CaseNode[] {
  return nodes.filter((n) => n.kind === "argument" && !edgesOf(n, nodes).some((e) => e.relation === "supports" && e.node.kind !== "issue"));
}

/**
 * The case as an argument: each issue, the arguments made on it, and what supports or opposes each argument (facts, evidence,
 * law). The research agent draws the links; an argument it found nothing for shows plainly as unsupported, and the lawyer can
 * ask it to look again or add a link by hand.
 */
export function ArgumentTree({
  nodes,
  selectedId,
  busy,
  researching,
  onResearch,
  onSelect,
  onOpenDocument,
  onLink,
}: {
  nodes: CaseNode[];
  selectedId: string | null;
  busy: boolean;
  /** The research agent is working on the arguments. */
  researching: boolean;
  /** Asks the research agent to look at the arguments again. */
  onResearch: () => void;
  onSelect: (id: string) => void;
  onOpenDocument: (doc: Doc) => void;
  onLink: (node: CaseNode, links: CaseNode["links"]) => Promise<void>;
}) {
  const issues = nodes.filter((n) => n.kind === "issue").sort((a, b) => a.position - b.position);
  const args = nodes.filter((n) => n.kind === "argument").sort((a, b) => a.position - b.position);
  const issueIds = new Set(issues.map((i) => i.id));

  const groups = issues.map((issue) => ({ issue, args: args.filter((a) => edgesOf(a, nodes).some((e) => e.node.id === issue.id)) }));
  const tied = new Set(groups.flatMap((g) => g.args.map((a) => a.id)));
  const loose = args.filter((a) => !tied.has(a.id));
  const unsupported = unsupportedArguments(nodes).length;

  if (!issues.length && !args.length) {
    return (
      <div className="px-5 py-8 text-center">
        <p className="text-[13px] leading-relaxed text-foreground/55">No arguments yet. Lirava drafts them from your case papers once they are read and you have said which side we act for.</p>
        <button type="button" onClick={onResearch} disabled={researching || busy} className="btn-secondary mt-4 inline-flex h-8 items-center gap-1.5 px-3 text-[12px] disabled:opacity-60">
          {researching ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
          {researching ? "Working…" : "Draft arguments now"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1">
        <p className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-foreground/60">
          {researching
            ? "Lirava is drafting arguments and finding what backs them…"
            : args.some((a) => a.origin === "research" && a.status === "proposed")
              ? "Drafted by Lirava from your case papers. Confirm the ones you will run, and delete the rest."
              : unsupported > 0
                ? `Nothing on the case backs ${unsupported} of ${args.length} ${args.length === 1 ? "argument" : "arguments"} yet. That may be a real gap.`
                : args.length
                  ? "Every argument has something backing it."
                  : ""}
        </p>
        <button type="button" onClick={onResearch} disabled={researching || busy} className="btn-secondary inline-flex h-8 items-center gap-1.5 px-3 text-[12px] disabled:opacity-60">
          {researching ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
          {researching ? "Working…" : "Draft again"}
        </button>
      </div>
      {groups.map(({ issue, args: list }) => (
        <section key={issue.id}>
          <Row node={issue} selected={selectedId === issue.id} onSelect={onSelect} onOpenDocument={onOpenDocument} tag={{ text: "ISSUE", className: "text-red-300" }} />
          <div className="ml-4 mt-1 space-y-2 border-l border-border pl-3">
            {list.length === 0 && <p className="px-2 py-1 text-[12.5px] text-foreground/45">No argument on this issue yet.</p>}
            {list.map((a) => (
              <ArgumentCard key={a.id} arg={a} nodes={nodes} issueIds={issueIds} selectedId={selectedId} busy={busy} onSelect={onSelect} onOpenDocument={onOpenDocument} onLink={onLink} />
            ))}
          </div>
        </section>
      ))}
      {loose.length > 0 && (
        <section>
          <p className="px-2.5 text-[12px] font-medium uppercase tracking-wide text-foreground/50">{issues.length ? "Not tied to an issue" : "Arguments"}</p>
          <div className="mt-1 space-y-2">
            {loose.map((a) => (
              <ArgumentCard key={a.id} arg={a} nodes={nodes} issueIds={issueIds} selectedId={selectedId} busy={busy} onSelect={onSelect} onOpenDocument={onOpenDocument} onLink={onLink} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ArgumentCard({
  arg,
  nodes,
  issueIds,
  selectedId,
  busy,
  onSelect,
  onOpenDocument,
  onLink,
}: {
  arg: CaseNode;
  nodes: CaseNode[];
  issueIds: Set<string>;
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onOpenDocument: (doc: Doc) => void;
  onLink: (node: CaseNode, links: CaseNode["links"]) => Promise<void>;
}) {
  const related = edgesOf(arg, nodes).filter((e) => !issueIds.has(e.node.id));
  const count = (r: CaseNodeRelation) => related.filter((e) => e.relation === r).length;
  const supports = count("supports");
  const against = count("contradicts");
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState("");
  const [relation, setRelation] = useState<CaseNodeRelation>("supports");
  // Anything not already tied to this argument can be linked: facts, evidence, law, and the issues it answers.
  const linked = new Set(edgesOf(arg, nodes).map((e) => e.node.id));
  const options = nodes.filter((n) => n.kind !== "section" && n.id !== arg.id && !linked.has(n.id));

  return (
    <div className="rounded-xl border border-border bg-card/40 p-1.5">
      <Row node={arg} selected={selectedId === arg.id} onSelect={onSelect} onOpenDocument={onOpenDocument} showBody tag={arg.origin === "research" ? { text: "DRAFTED BY LIRAVA", className: "text-brand-readable" } : undefined} />
      <p className="px-2.5 pb-1 text-[12px]">
        {supports === 0 && against === 0 ? (
          <span className="font-medium text-amber-300">Nothing on the case backs this yet</span>
        ) : (
          <>
            <span className="text-emerald-300">{supports} supporting</span>
            {against > 0 && <span className="text-red-300"> · {against} against</span>}
          </>
        )}
      </p>
      {related.length > 0 && (
        <div className="ml-4 border-l border-border pl-1">
          {related.map((e) => (
            <Row key={e.node.id} node={e.node} selected={selectedId === e.node.id} onSelect={onSelect} onOpenDocument={onOpenDocument} tag={{ text: `${RELATION_LABEL[e.relation].toUpperCase()} · ${KIND_LABEL[e.node.kind].toUpperCase()}`, className: RELATION_STYLE[e.relation] }} />
          ))}
        </div>
      )}
      <div className="px-2.5 pb-1.5 pt-1">
        {!adding ? (
          <button type="button" onClick={() => setAdding(true)} disabled={options.length === 0} className="inline-flex items-center gap-1 text-[12px] text-brand-readable hover:underline disabled:opacity-50">
            <Plus className="size-3.5" /> Add a link yourself
          </button>
        ) : (
          <div className="space-y-2">
            <select aria-label="What to link" value={target} onChange={(e) => setTarget(e.target.value)} className="field h-9 w-full text-[12.5px]">
              <option value="">Choose…</option>
              {options.map((n) => (
                <option key={n.id} value={n.id}>
                  {KIND_LABEL[n.kind]}: {n.title.length > 70 ? `${n.title.slice(0, 69)}…` : n.title}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-2">
              {nodes.find((n) => n.id === target)?.kind !== "issue" && (
                <select aria-label="How it relates" value={relation} onChange={(e) => setRelation(e.target.value as CaseNodeRelation)} className="field h-8 text-[12px]">
                  <option value="supports">Supports this argument</option>
                  <option value="contradicts">Goes against it</option>
                  <option value="cites">Cited by it</option>
                </select>
              )}
              <button
                type="button"
                disabled={busy || !target}
                onClick={async () => {
                  const picked = nodes.find((n) => n.id === target);
                  if (picked?.kind === "issue") await onLink(arg, [...arg.links, { to: picked.id, relation: "supports" }]); // the argument answers the issue
                  else if (picked) await onLink(picked, [...picked.links, { to: arg.id, relation }]); // the fact, evidence or law supports (or opposes) the argument
                  setTarget("");
                  setAdding(false);
                }}
                className="btn-secondary h-8 px-3 text-[12px]"
              >
                Add link
              </button>
              <button type="button" onClick={() => setAdding(false)} className="btn-quiet h-8 px-2 text-[12px]">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
