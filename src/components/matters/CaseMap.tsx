"use client";

import { useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import type { CaseNode, CaseNodeKind, CaseNodeStatus } from "@/lib/types";

/** One colour per kind of item, so the map can be read at a glance. */
export const KIND_COLOR: Record<CaseNodeKind, string> = {
  section: "#a1a1aa",
  party: "#60a5fa",
  fact: "#34d399",
  event: "#fbbf24",
  issue: "#f87171",
  law: "#a78bfa",
  argument: "#f472b6",
  evidence: "#2dd4bf",
  question: "#fb923c",
  note: "#94a3b8",
};

const SECTION_KIND: Record<string, CaseNodeKind> = {
  Parties: "party",
  Facts: "fact",
  Chronology: "event",
  Issues: "issue",
  "Law and authorities": "law",
  Arguments: "argument",
  "Evidence and documents": "evidence",
  "Open questions": "question",
};

const SHORT: Record<string, string> = {
  Chronology: "Dates",
  "Law and authorities": "Law",
  "Evidence and documents": "Evidence",
  "Open questions": "Questions",
};

const RELATION_COLOR = { supports: "#34d399", contradicts: "#f87171", cites: "#94a3b8" } as const;

const W = 1200;
const H = 820;
const CX = W / 2;
const CY = H / 2;
const MAX_PER_SECTION = 14;

type Placed = { node: CaseNode; x: number; y: number; angle: number; more?: number };
type Branch = { section: CaseNode; x: number; y: number; angle: number; color: string; items: Placed[]; total: number };

const at = (angle: number, radius: number) => ({ x: CX + radius * Math.cos(angle), y: CY + radius * Math.sin(angle) });
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Places the sections around the matter and each section's items in a fan around it. Pure, so the same case always looks the same. */
function layout(nodes: CaseNode[], filter: "all" | CaseNodeStatus): Branch[] {
  const sections = nodes.filter((n) => n.kind === "section").sort((a, b) => a.position - b.position);
  const count = Math.max(1, sections.length);
  return sections.map((section, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    const all = nodes.filter((n) => n.parentId === section.id && (filter === "all" || n.status === filter)).sort((a, b) => a.position - b.position);
    const shown = all.slice(0, MAX_PER_SECTION);
    const span = Math.min(((2 * Math.PI) / count) * 0.95, Math.max(shown.length, 1) * 0.13);
    const items: Placed[] = shown.map((node, k) => {
      const t = shown.length === 1 ? 0 : k / (shown.length - 1) - 0.5;
      const a = angle + t * span;
      return { node, angle: a, ...at(a, 265 + (k % 3) * 56) };
    });
    const color = KIND_COLOR[SECTION_KIND[section.title] ?? "note"];
    return { section, ...at(angle, 160), angle, color, items, total: all.length };
  });
}

function ringProps(status: CaseNodeStatus) {
  if (status === "confirmed") return { stroke: "#34d399", strokeWidth: 2.5 };
  if (status === "disputed") return { stroke: "#f87171", strokeWidth: 2.5 };
  return { stroke: "#fbbf24", strokeWidth: 2, strokeDasharray: "3 3" };
}

type Offsets = Record<string, { x: number; y: number }>;

/** Where the lawyer moved things to is remembered per matter, in this browser. */
function loadOffsets(key?: string): Offsets {
  if (!key || typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "{}") as Offsets;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * The case as a mind map: the matter in the centre, a branch for each section (parties, facts, dates, issues, law, arguments,
 * evidence, questions), and the items fanned out around each branch. Links the lawyer drew between items show as curves
 * (green supports, red contradicts, grey cites). Click a node to select it. Drag any item to move it, drag a branch to move it
 * with its items, drag the background to move around, and scroll to zoom. Moves are remembered.
 */
export default function CaseMap({
  title,
  nodes,
  selectedId,
  onSelect,
  filter = "all",
  compact = false,
  small = false,
  storageKey,
}: {
  title: string;
  nodes: CaseNode[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  filter?: "all" | CaseNodeStatus;
  /** A small preview: no item labels, no zoom controls, no moving. */
  compact?: boolean;
  /** Interactive but shown in a narrow space: bigger dots and names, and only the selected item is labelled. */
  small?: boolean;
  /** Where to remember the positions the lawyer moved things to. */
  storageKey?: string;
}) {
  const base = useMemo(() => layout(nodes, filter), [nodes, filter]);
  const [offsets, setOffsets] = useState<Offsets>(() => loadOffsets(storageKey));
  const branches = useMemo(
    () =>
      base.map((b) => {
        const s = offsets[b.section.id];
        return { ...b, x: s?.x ?? b.x, y: s?.y ?? b.y, items: b.items.map((p) => ({ ...p, ...(offsets[p.node.id] ?? {}) })) };
      }),
    [base, offsets],
  );
  const placed = useMemo(() => new Map(branches.flatMap((b) => b.items.map((p) => [p.node.id, p] as const))), [branches]);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const pan = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  const move = useRef<{ px: number; py: number; from: Offsets; start: Offsets; last: Offsets | null } | null>(null);
  /** True from the first real movement of a drag until the next press, so the click that ends a drag does not select. */
  const moved = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const save = (next: Offsets) => {
    setOffsets(next);
    if (!storageKey) return;
    try {
      if (Object.keys(next).length) window.localStorage.setItem(storageKey, JSON.stringify(next));
      else window.localStorage.removeItem(storageKey);
    } catch {
      /* the layout just is not remembered */
    }
  };

  const selected = selectedId ? nodes.find((n) => n.id === selectedId) ?? null : null;
  const related = new Set<string>(selected ? [selected.id, ...selected.links.map((l) => l.to), ...nodes.filter((n) => n.links.some((l) => l.to === selected.id)).map((n) => n.id)] : []);
  const dim = (id: string) => (selected && !related.has(id) && selected.kind !== "section" ? 0.3 : 1);

  const zoom = (factor: number) => setView((v) => ({ ...v, k: Math.min(2.5, Math.max(0.6, v.k * factor)) }));
  const box = { w: W / view.k, h: H / view.k };
  const viewBox = `${CX - box.w / 2 + view.x} ${CY - box.h / 2 + view.y} ${box.w} ${box.h}`;
  const big = compact || small;
  const rs = compact ? 1.5 : small ? 1.7 : 1; // nodes are drawn larger in the preview so they stay visible when scaled down
  /** Map units per screen pixel (the picture is letterboxed, so the smaller side decides). */
  const unitsPerPixel = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect && rect.width && rect.height ? 1 / Math.min(rect.width / box.w, rect.height / box.h) : 1;
  };

  /** Dragging an item moves it; dragging a branch moves it together with its items. */
  const startMove = (e: React.PointerEvent, ids: Array<{ id: string; x: number; y: number }>) => {
    if (compact) return;
    e.stopPropagation();
    moved.current = false;
    move.current = { px: e.clientX, py: e.clientY, from: Object.fromEntries(ids.map((i) => [i.id, { x: i.x, y: i.y }])), start: offsets, last: null };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const doMove = (e: React.PointerEvent) => {
    const m = move.current;
    if (!m) return;
    if (!moved.current && Math.abs(e.clientX - m.px) + Math.abs(e.clientY - m.py) <= 4) return;
    moved.current = true;
    const k = unitsPerPixel();
    const dx = (e.clientX - m.px) * k;
    const dy = (e.clientY - m.py) * k;
    const next = { ...m.start, ...Object.fromEntries(Object.entries(m.from).map(([id, o]) => [id, { x: o.x + dx, y: o.y + dy }])) };
    m.last = next;
    setOffsets(next);
  };
  const endMove = () => {
    const m = move.current;
    if (!m) return;
    move.current = null;
    if (moved.current && m.last) save(m.last);
  };
  const choose = (id: string) => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    onSelect(id);
  };

  return (
    <div className="relative size-full">
      <svg
        ref={svgRef}
        viewBox={compact ? `0 0 ${W} ${H}` : viewBox}
        role="group"
        aria-label={`Case map of ${title}`}
        className={`size-full touch-none select-none ${compact ? "" : "cursor-grab active:cursor-grabbing"}`}
        onWheel={compact ? undefined : (e) => zoom(e.deltaY < 0 ? 1.1 : 0.9)}
        onPointerDown={
          compact
            ? undefined
            : (e) => {
                pan.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y };
                (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
              }
        }
        onPointerMove={
          compact
            ? undefined
            : (e) => {
                const d = pan.current;
                if (!d) return;
                const k = unitsPerPixel();
                setView((v) => ({ ...v, x: d.vx - (e.clientX - d.px) * k, y: d.vy - (e.clientY - d.py) * k }));
              }
        }
        onPointerUp={() => {
          pan.current = null;
        }}
      >
        {/* Branches */}
        {branches.map((b) => (
          <g key={`edges-${b.section.id}`} fill="none" opacity={selected ? 0.55 : 1}>
            <path d={`M${CX} ${CY} Q${(CX + b.x) / 2} ${(CY + b.y) / 2 - 18} ${b.x} ${b.y}`} stroke={b.color} strokeWidth={3} opacity={0.5} />
            {b.items.map((p) => (
              <path key={p.node.id} d={`M${b.x} ${b.y} Q${(b.x + p.x) / 2 + 8} ${(b.y + p.y) / 2 - 8} ${p.x} ${p.y}`} stroke={b.color} strokeWidth={1.5} opacity={0.4 * dim(p.node.id) + 0.1} />
            ))}
          </g>
        ))}

        {/* Links the lawyer drew between items */}
        {!compact &&
          nodes.flatMap((n) =>
            n.links.map((l) => {
              const a = placed.get(n.id);
              const z = placed.get(l.to);
              if (!a || !z) return null;
              const active = selected && (selected.id === n.id || selected.id === l.to);
              const mx = (a.x + z.x) / 2 + (CX - (a.x + z.x) / 2) * 0.35;
              const my = (a.y + z.y) / 2 + (CY - (a.y + z.y) / 2) * 0.35;
              return (
                <path
                  key={`${n.id}-${l.to}-${l.relation}`}
                  d={`M${a.x} ${a.y} Q${mx} ${my} ${z.x} ${z.y}`}
                  fill="none"
                  stroke={RELATION_COLOR[l.relation]}
                  strokeWidth={active ? 3 : 1.75}
                  strokeDasharray={l.relation === "cites" ? "2 5" : l.relation === "contradicts" ? "7 4" : undefined}
                  opacity={active ? 0.95 : selected ? 0.15 : 0.5}
                />
              );
            }),
          )}

        {/* Items */}
        {branches.flatMap((b) =>
          b.items.map((p) => {
            const right = p.x >= b.x;
            const isSel = selectedId === p.node.id;
            return (
              <g
                key={p.node.id}
                role="button"
                tabIndex={compact ? -1 : 0}
                aria-label={`${p.node.kind}: ${p.node.title} (${p.node.status})`}
                aria-pressed={isSel}
                opacity={dim(p.node.id)}
                className={compact ? "" : "cursor-pointer outline-none"}
                onPointerDown={(e) => startMove(e, [{ id: p.node.id, x: p.x, y: p.y }])}
                onPointerMove={doMove}
                onPointerUp={endMove}
                onClick={() => choose(p.node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(p.node.id);
                  }
                }}
              >
                <title>{p.node.title}</title>
                <circle cx={p.x} cy={p.y} r={(isSel ? 15 : 10) * rs} fill={KIND_COLOR[p.node.kind]} opacity={isSel ? 1 : 0.9} />
                <circle cx={p.x} cy={p.y} r={(isSel ? 18 : 13) * rs} fill="none" {...ringProps(p.node.status)} />
                {!compact && (!small || isSel) && (
                  <text x={p.x + (right ? 22 * rs : -22 * rs)} y={p.y + 4 * rs} textAnchor={right ? "start" : "end"} fontSize={small ? 28 : isSel ? 15 : 12.5} fontWeight={isSel ? 600 : 400} className="fill-foreground">
                    {clip(p.node.title, small ? 24 : isSel ? 40 : 20)}
                  </text>
                )}
              </g>
            );
          }),
        )}

        {/* Sections */}
        {branches.map((b) => {
          const isSel = selectedId === b.section.id;
          return (
            <g
              key={b.section.id}
              role="button"
              tabIndex={compact ? -1 : 0}
              aria-label={`${b.section.title}, ${b.total} ${b.total === 1 ? "item" : "items"}`}
              aria-pressed={isSel}
              className={compact ? "cursor-pointer" : "cursor-pointer outline-none"}
              onPointerDown={(e) => startMove(e, [{ id: b.section.id, x: b.x, y: b.y }, ...b.items.map((p) => ({ id: p.node.id, x: p.x, y: p.y }))])}
              onPointerMove={doMove}
              onPointerUp={endMove}
              onClick={() => choose(b.section.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(b.section.id);
                }
              }}
            >
              <circle cx={b.x} cy={b.y} r={(isSel ? 40 : 34) * (big ? 1.25 : 1)} fill={b.color} opacity={0.18} />
              <circle cx={b.x} cy={b.y} r={(isSel ? 40 : 34) * (big ? 1.25 : 1)} fill="none" stroke={b.color} strokeWidth={isSel ? 4 : 2.5} />
              <text x={b.x} y={b.y + (big ? 10 : 7)} textAnchor="middle" fontSize={big ? 30 : 22} fontWeight={600} className="fill-foreground">
                {b.total}
              </text>
              <text x={b.x} y={b.y + (big ? 64 : 56)} textAnchor="middle" fontSize={big ? 27 : 16} className="fill-foreground/80">
                {big ? (SHORT[b.section.title] ?? b.section.title) : b.section.title}
              </text>
            </g>
          );
        })}

        {/* The matter */}
        <g>
          <circle cx={CX} cy={CY} r={big ? 66 : 56} className="fill-brand" opacity={0.95} />
          <text x={CX} y={CY + 5} textAnchor="middle" fontSize={big ? 24 : 15} fontWeight={700} className="fill-background">
            {clip(title, big ? 12 : 16)}
          </text>
        </g>
      </svg>

      {!compact && (
        <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-border bg-card/90 p-1">
          <button type="button" onClick={() => zoom(1.2)} aria-label="Zoom in" className="btn-quiet size-8 p-0"><Plus className="size-4" /></button>
          <button type="button" onClick={() => zoom(0.83)} aria-label="Zoom out" className="btn-quiet size-8 p-0"><Minus className="size-4" /></button>
          <button type="button" onClick={() => setView({ x: 0, y: 0, k: 1 })} aria-label="Reset view" className="btn-quiet size-8 p-0"><Crosshair className="size-4" /></button>
          {Object.keys(offsets).length > 0 && (
            <button type="button" onClick={() => save({})} className="btn-quiet inline-flex h-8 items-center gap-1.5 px-2 text-[12px]" title="Put everything back where it started">
              <RotateCcw className="size-3.5" /> Reset layout
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** What the colours and outlines mean. */
export function MapLegend() {
  const kinds: CaseNodeKind[] = ["party", "fact", "event", "issue", "law", "argument", "evidence", "question"];
  return (
    <div className="space-y-3 text-[12px] text-foreground/70">
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {kinds.map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: KIND_COLOR[k] }} />
            {k[0].toUpperCase() + k.slice(1)}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-emerald-400" /> Confirmed</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-dashed border-amber-400" /> To review</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full border-2 border-red-400" /> Disputed</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 bg-emerald-400" /> Supports</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dashed border-red-400" /> Contradicts</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dotted border-slate-400" /> Cites</span>
      </div>
    </div>
  );
}
