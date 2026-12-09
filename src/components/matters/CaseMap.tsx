"use client";

import { useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus, RotateCcw } from "lucide-react";
import type { CaseNode, CaseNodeKind, CaseNodeStatus } from "@/lib/types";

/** Chalk colours on a dark board, one per kind of item, so the board can be read at a glance. */
export const KIND_COLOR: Record<CaseNodeKind, string> = {
  section: "#cbd5e1",
  party: "#60a5fa",
  fact: "#4ade80",
  event: "#fbbf24",
  issue: "#f87171",
  law: "#a78bfa",
  argument: "#f472b6",
  evidence: "#2dd4bf",
  question: "#fb923c",
  note: "#94a3b8",
};
const INK = "#f1f5f9";
const HAND = 'var(--font-hand), "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';
const STATUS_COLOR: Record<CaseNodeStatus, string> = { confirmed: "#4ade80", proposed: "#fbbf24", disputed: "#f87171" };

// A seeded generator: the same item always gets the same wobble, so the board does not shimmer as it is dragged or redrawn.
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n: number) => n.toFixed(1);

/** A smooth curve through the points (Catmull-Rom turned into Bezier segments). */
function through(pts: Array<[number, number]>): string {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** A line as a hand would draw it: not quite straight, bowing a little to one side. */
function penLine(x1: number, y1: number, x2: number, y2: number, seed: string, bow = 0.07): string {
  const rand = rng(seed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(22, len * bow);
  const o1 = (rand() - 0.5) * 2 * amp;
  const o2 = (rand() - 0.5) * 2 * amp;
  return through([
    [x1, y1],
    [x1 + dx * 0.33 + nx * o1, y1 + dy * 0.33 + ny * o1],
    [x1 + dx * 0.66 + nx * o2, y1 + dy * 0.66 + ny * o2],
    [x2, y2],
  ]);
}

/** A circle as a hand would draw it: slightly lopsided, and the pen overshoots where it started. */
function penCircle(cx: number, cy: number, r: number, seed: string): string {
  const rand = rng(seed);
  const n = 9;
  const start = rand() * Math.PI * 2;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = start + (Math.PI * 2 * 1.08 * i) / n;
    const rr = r * (0.95 + rand() * 0.1) + (i / n) * r * 0.07;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  return through(pts);
}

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

const RELATION_COLOR = { supports: "#4ade80", contradicts: "#f87171", cites: "#94a3b8" } as const;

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
 * The case as a mind map, drawn like chalk on a dark board: the matter in the centre, a branch for each section (parties, facts, dates, issues, law, arguments,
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
    <div
      className="relative size-full overflow-hidden rounded-[inherit]"
      style={{
        background: "radial-gradient(120% 90% at 25% 10%, #20252c 0%, #181b21 65%, #121418 100%)",
        boxShadow: "inset 0 0 0 1px #2c323b, inset 0 0 40px rgba(0,0,0,0.35)",
      }}
    >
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
        {/* Branches, drawn in the section's marker colour */}
        {branches.map((b) => (
          <g key={`edges-${b.section.id}`} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={selected ? 0.6 : 1}>
            <path d={penLine(CX, CY, b.x, b.y, `${b.section.id}-a`, 0.1)} stroke={b.color} strokeWidth={4.5} opacity={0.85} />
            <path d={penLine(CX, CY, b.x, b.y, `${b.section.id}-b`, 0.1)} stroke={b.color} strokeWidth={1.5} opacity={0.45} />
            {b.items.map((p) => (
              <path key={p.node.id} d={penLine(b.x, b.y, p.x, p.y, `e-${p.node.id}`, 0.12)} stroke={b.color} strokeWidth={2.4} opacity={0.75 * dim(p.node.id)} />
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
                  d={through([[a.x, a.y], [mx, my], [z.x, z.y]])}
                  fill="none"
                  strokeLinecap="round"
                  stroke={RELATION_COLOR[l.relation]}
                  strokeWidth={active ? 4 : 2.6}
                  strokeDasharray={l.relation === "cites" ? "2 8" : l.relation === "contradicts" ? "12 7" : undefined}
                  opacity={active ? 1 : selected ? 0.2 : 0.7}
                />
              );
            }),
          )}

        {/* Items: a marker dot, ringed in the colour of its status */}
        {branches.flatMap((b) =>
          b.items.map((p) => {
            const right = p.x >= b.x;
            const isSel = selectedId === p.node.id;
            const status = STATUS_COLOR[p.node.status];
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
                <circle cx={p.x} cy={p.y} r={(isSel ? 17 : 13) * rs} fill="transparent" />
                <path d={penCircle(p.x, p.y, (isSel ? 9 : 7) * rs, `d-${p.node.id}`)} fill={KIND_COLOR[p.node.kind]} stroke={KIND_COLOR[p.node.kind]} strokeWidth={3} strokeLinecap="round" />
                <path
                  d={penCircle(p.x, p.y, (isSel ? 15 : 12) * rs, `r-${p.node.id}`)}
                  fill="none"
                  stroke={status}
                  strokeWidth={isSel ? 3.4 : 2.4}
                  strokeLinecap="round"
                  strokeDasharray={p.node.status === "proposed" ? "5 6" : undefined}
                />
                {!compact && (!small || isSel) && (
                  <text
                    x={p.x + (right ? 22 * rs : -22 * rs)}
                    y={p.y + 5 * rs}
                    textAnchor={right ? "start" : "end"}
                    fontSize={small ? 34 : isSel ? 22 : 18}
                    fontWeight={isSel ? 700 : 500}
                    fill={INK}
                    style={{ fontFamily: HAND }}
                  >
                    {clip(p.node.title, small ? 24 : isSel ? 40 : 22)}
                  </text>
                )}
              </g>
            );
          }),
        )}

        {/* Sections: circled and highlighted, with the name underlined */}
        {branches.map((b) => {
          const isSel = selectedId === b.section.id;
          const r = (isSel ? 42 : 36) * (big ? 1.25 : 1);
          const name = SHORT[b.section.title] ?? b.section.title;
          const above = b.y < CY - 20; // the name goes on the outer side, away from the lines to the centre
          const size = big ? 36 : 24;
          const half = Math.min(150, name.length * size * 0.24);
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
              <circle cx={b.x} cy={b.y} r={r + 8} fill="transparent" />
              <path d={penCircle(b.x, b.y, r, `s-${b.section.id}`)} fill={b.color} fillOpacity={0.14} stroke={b.color} strokeWidth={isSel ? 5 : 3.6} strokeLinecap="round" strokeLinejoin="round" />
              {isSel && <path d={penCircle(b.x, b.y, r + 7, `s2-${b.section.id}`)} fill="none" stroke={b.color} strokeWidth={2} strokeLinecap="round" opacity={0.6} />}
              <text x={b.x} y={b.y + (big ? 12 : 9)} textAnchor="middle" fontSize={big ? 36 : 28} fontWeight={700} fill={INK} style={{ fontFamily: HAND }}>
                {b.total}
              </text>
              <text x={b.x} y={above ? b.y - r - size * 0.45 : b.y + r + size * 0.95} textAnchor="middle" fontSize={size} fontWeight={700} fill={b.color} style={{ fontFamily: HAND }}>
                {name}
              </text>
              <path d={penLine(b.x - half, above ? b.y - r - size * 0.3 : b.y + r + size * 1.15, b.x + half, above ? b.y - r - size * 0.3 : b.y + r + size * 1.15, `u-${b.section.id}`, 0.05)} fill="none" stroke={b.color} strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
            </g>
          );
        })}

        {/* The matter, in highlighter */}
        <g>
          <path d={penCircle(CX, CY, big ? 70 : 60, "centre-fill")} fill="#fde047" fillOpacity={0.2} stroke="none" />
          <path d={penCircle(CX, CY, big ? 70 : 60, "centre")} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
          <path d={penCircle(CX, CY, big ? 76 : 66, "centre-2")} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
          <text x={CX} y={CY + 6} textAnchor="middle" fontSize={big ? 30 : 24} fontWeight={700} fill={INK} style={{ fontFamily: HAND }}>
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
