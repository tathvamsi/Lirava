"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  allegation: "#e879f9",
  evidence: "#2dd4bf",
  question: "#fb923c",
  note: "#94a3b8",
};
const INK = "#f1f5f9";
const SANS = 'var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif';
const HALO = "#14171c";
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
  Allegations: "allegation",
  Chronology: "event",
  Issues: "issue",
  "Law and authorities": "law",
  Arguments: "argument",
  "Evidence and documents": "evidence",
  "Open questions": "question",
};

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

const SHORT: Record<string, string> = {
  Chronology: "Dates",
  "Law and authorities": "Law",
  "Evidence and documents": "Evidence",
  "Open questions": "Questions",
};

const RELATION_COLOR = { supports: "#4ade80", contradicts: "#f87171", cites: "#94a3b8" } as const;

const RADIAL_W = 1200;
const RADIAL_H = 820;
const MAX_PER_SECTION = 14;

type Placed = { node: CaseNode; x: number; y: number; angle: number };
type Branch = { section: CaseNode; x: number; y: number; angle: number; color: string; items: Placed[]; total: number; /** Items not drawn (the section is long): the count is shown as "+N more". */ more: number; moreY: number };
type World = { branches: Branch[]; w: number; h: number };
type Mode = "radial" | "small" | "full";

/** Spacing for the readable layouts: a fixed gap between leaves, so every label has room and none can overlap. */
const GEO = {
  small: { gap: 58, secX: 92, leafX: 158, r: 28, chars: 14, font: 15, cardW: 190 },
  full: { gap: 64, secX: 300 - 125, leafX: 300, r: 36, chars: 26, font: 16, cardW: 280 },
} as const;

/** A label over at most two lines, breaking at a space where it can. */
function wrap(text: string, max: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return [clean];
  let cut = clean.lastIndexOf(" ", max);
  if (cut < max * 0.3) cut = max;
  const rest = clean.slice(cut).trim();
  return [clean.slice(0, cut).trimEnd(), rest.length > max ? `${rest.slice(0, max - 1).trimEnd()}…` : rest];
}
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const colorOf = (section: CaseNode) => KIND_COLOR[SECTION_KIND[section.title] ?? "note"];
const itemsOf = (nodes: CaseNode[], section: CaseNode, filter: "all" | CaseNodeStatus) =>
  nodes.filter((n) => n.parentId === section.id && (filter === "all" || n.status === filter)).sort((a, b) => a.position - b.position);

/** A small preview: sections in a ring around the matter, items fanned out around each. No labels, so no room is needed for them. */
function radial(nodes: CaseNode[], filter: "all" | CaseNodeStatus): World {
  const cx = RADIAL_W / 2;
  const cy = RADIAL_H / 2;
  const at = (angle: number, radius: number) => ({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  const sections = nodes.filter((n) => n.kind === "section").sort((a, b) => a.position - b.position);
  const count = Math.max(1, sections.length);
  const branches = sections.map((section, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
    const all = itemsOf(nodes, section, filter);
    const shown = all.slice(0, MAX_PER_SECTION);
    const span = Math.min(((2 * Math.PI) / count) * 0.95, Math.max(shown.length, 1) * 0.13);
    const items: Placed[] = shown.map((node, k) => {
      const f = shown.length === 1 ? 0 : k / (shown.length - 1) - 0.5;
      const a = angle + f * span;
      return { node, angle: a, ...at(a, 265 + (k % 3) * 56) };
    });
    return { section, ...at(angle, 160), angle, color: colorOf(section), items, total: all.length, more: 0, moreY: 0 };
  });
  return { branches, w: RADIAL_W, h: RADIAL_H };
}

/**
 * The readable layout: the matter in the middle, half the sections stacked down each side, and each section's items in a column
 * beside it, one row apiece with a label next to its dot. Rows are a fixed distance apart, and a section never starts before the
 * one above it has finished, so nothing touches. The board grows taller as the case grows.
 */
function columns(nodes: CaseNode[], filter: "all" | CaseNodeStatus, mode: "small" | "full"): World {
  const g = GEO[mode];
  const sections = nodes.filter((n) => n.kind === "section").sort((a, b) => a.position - b.position);
  const half = Math.ceil(sections.length / 2);
  const sides: Array<{ sign: 1 | -1; list: CaseNode[] }> = [
    { sign: 1, list: sections.slice(0, half) },
    { sign: -1, list: sections.slice(half) },
  ];
  const cap = mode === "small" ? 12 : 18;
  const prepared = sides.map((side) =>
    side.list.map((section) => {
      const all = itemsOf(nodes, section, filter);
      const shown = all.slice(0, cap);
      const more = all.length - shown.length;
      const rows = shown.length + (more > 0 ? 1 : 0);
      // Room for the circle and the name above it, even when the section has one item or none.
      const band = Math.max(rows * g.gap, 2 * g.r + 36) + 16;
      return { section, all, shown, more, rows, band };
    }),
  );
  const heights = prepared.map((list) => list.reduce((sum, x) => sum + x.band, 0));
  const w = 2 * (g.leafX + g.cardW / 2) + 80;
  const h = Math.max(...heights, 200) + 90;
  const cx = w / 2;
  const cy = h / 2;
  const branches: Branch[] = [];
  prepared.forEach((list, s) => {
    const sign = sides[s].sign;
    let top = cy - heights[s] / 2;
    for (const e of list) {
      const leafTop = top + (e.band - e.rows * g.gap) / 2;
      const items: Placed[] = e.shown.map((node, k) => ({ node, angle: 0, x: cx + sign * g.leafX, y: leafTop + (k + 0.5) * g.gap }));
      branches.push({
        section: e.section,
        x: cx + sign * g.secX,
        y: top + e.band / 2 + 8,
        angle: sign === 1 ? 0 : Math.PI,
        color: colorOf(e.section),
        items,
        total: e.all.length,
        more: e.more,
        moreY: leafTop + (e.shown.length + 0.5) * g.gap,
      });
      top += e.band;
    }
  });
  branches.sort((a, b) => a.section.position - b.section.position);
  return { branches, w, h };
}

const layout = (nodes: CaseNode[], filter: "all" | CaseNodeStatus, mode: Mode): World => (mode === "radial" ? radial(nodes, filter) : columns(nodes, filter, mode));

/** A quiet overview for the matter page: the case is read as sections and review work, not as a tiny diagram. */
function CompactCaseOverview({
  title,
  nodes,
  onSelect,
  filter,
}: {
  title: string;
  nodes: CaseNode[];
  onSelect: (id: string) => void;
  filter: "all" | CaseNodeStatus;
}) {
  const sections = nodes.filter((n) => n.kind === "section").sort((a, b) => a.position - b.position);
  const itemsFor = (section: CaseNode) => itemsOf(nodes, section, filter);
  const total = nodes.filter((n) => n.kind !== "section").length;
  const toReview = nodes.filter((n) => n.kind !== "section" && n.status === "proposed").length;

  return (
    <div className="relative size-full overflow-y-auto rounded-[inherit] bg-[#14171c] p-3 text-slate-100">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Case overview</p>
          <h3 className="mt-1 truncate text-[14px] font-semibold text-slate-100">{title}</h3>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-medium ${toReview ? "bg-amber-400/15 text-amber-200" : "bg-emerald-400/15 text-emerald-200"}`}>
          {toReview ? `${toReview} to review` : "Up to date"}
        </span>
      </div>

      <div className="mb-3 rounded-xl border border-slate-700/80 bg-slate-900/45 px-3 py-2.5">
        <p className="text-[11px] text-slate-400">Matter context</p>
        <p className="mt-1 text-[13px] text-slate-100">{total} items across {sections.length} sections</p>
        <p className="mt-1 text-[11px] text-slate-400">Choose a section to inspect the papers and links.</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {sections.map((section) => {
          const items = itemsFor(section);
          const review = items.filter((item) => item.status === "proposed").length;
          const first = items[0];
          const label = SHORT[section.title] ?? section.title;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelect(section.id)}
              aria-label={`${section.title}, ${items.length} ${items.length === 1 ? "item" : "items"}`}
              className="group min-w-0 rounded-xl border border-slate-700/80 bg-slate-900/35 p-3 text-left transition-colors hover:border-slate-500 hover:bg-slate-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              style={{ borderLeftColor: colorOf(section), borderLeftWidth: 3 }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[12px] font-semibold text-slate-100">{label}</span>
                <span className="shrink-0 text-[11px] text-slate-400">{items.length}</span>
              </div>
              <p className="mt-1.5 truncate text-[11px] text-slate-400">{first?.title ?? "Nothing here yet"}</p>
              <div className="mt-2 flex items-center justify-between gap-2 text-[10px]">
                <span className="text-slate-500">Open section</span>
                {review > 0 && <span className="text-amber-200">{review} to review</span>}
              </div>
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-center text-[10px] text-slate-500">The full relationship map is available inside the case tree.</p>
    </div>
  );
}

/** How far the lawyer moved each thing from where the layout puts it. Kept as a distance, not a position, so a change to the layout (or new items) never throws old moves out of place. */
type Offsets = Record<string, { x: number; y: number }>;

/** What the lawyer moved is remembered per matter and per kind of board, in this browser. */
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
  const mode: Mode = compact ? "radial" : small ? "small" : "full";
  const world = useMemo(() => layout(nodes, filter, mode), [nodes, filter, mode]);
  const base = world.branches;
  const worldW = world.w;
  const worldH = world.h;
  const cx = worldW / 2;
  const cy = worldH / 2;
  const geo = mode === "radial" ? null : GEO[mode];
  // The "v3" is the format: moves saved by earlier versions were absolute positions and are not read.
  const key = storageKey ? `${storageKey}.v3.${mode}` : undefined;
  const [offsets, setOffsets] = useState<Offsets>(() => loadOffsets(key));
  const branches = useMemo(
    () =>
      base.map((b) => {
        const s = offsets[b.section.id];
        return { ...b, x: b.x + (s?.x ?? 0), y: b.y + (s?.y ?? 0), items: b.items.map((p) => ({ ...p, x: p.x + (offsets[p.node.id]?.x ?? 0), y: p.y + (offsets[p.node.id]?.y ?? 0) })) };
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
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const save = (next: Offsets) => {
    setOffsets(next);
    if (!key) return;
    try {
      if (Object.keys(next).length) window.localStorage.setItem(key, JSON.stringify(next));
      else window.localStorage.removeItem(key);
    } catch {
      /* the layout just is not remembered */
    }
  };

  const selected = selectedId ? nodes.find((n) => n.id === selectedId) ?? null : null;
  const related = new Set<string>(selected ? [selected.id, ...selected.links.map((l) => l.to), ...nodes.filter((n) => n.links.some((l) => l.to === selected.id)).map((n) => n.id)] : []);
  const dim = (id: string) => (selected && !related.has(id) && selected.kind !== "section" ? 0.3 : 1);

  const zoom = (factor: number) => setView((v) => ({ ...v, k: Math.min(2.5, Math.max(0.5, v.k * factor)) }));
  // The preview shows the whole board. The readable boards fit the width (so text keeps its size) and scroll down by dragging.
  const boxW = compact ? worldW : worldW / view.k;
  const aspect = size.w && size.h ? size.h / size.w : worldH / worldW;
  const boxH = compact ? worldH : boxW * aspect;
  const top = compact ? 0 : worldH > boxH ? 0 : (worldH - boxH) / 2;
  const viewBox = compact ? `0 0 ${worldW} ${worldH}` : `${cx - boxW / 2 + view.x} ${top + view.y} ${boxW} ${boxH}`;
  /** Screen pixels per map unit. */
  const ppu = size.w && size.h ? Math.min(size.w / boxW, size.h / boxH) : 0.6;
  // The preview has no room for fixed-size text, so its text is sized in screen pixels; the readable boards use the layout's own sizes.
  const t = (px: number) => (compact ? px / ppu : px);
  const rs = compact ? Math.max(1.5, t(5) / 10) : mode === "small" ? 1.15 : 1;
  /** Map units per screen pixel. */
  const unitsPerPixel = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect && rect.width ? boxW / rect.width : 1;
  };

  /** Dragging an item moves it; dragging a branch moves it together with its items. */
  const startMove = (e: React.PointerEvent, ids: Array<{ id: string; x: number; y: number }>) => {
    if (compact) return;
    e.stopPropagation();
    moved.current = false;
    move.current = { px: e.clientX, py: e.clientY, from: Object.fromEntries(ids.map((i) => [i.id, offsets[i.id] ?? { x: 0, y: 0 }])), start: offsets, last: null };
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

  return compact ? (
    <CompactCaseOverview title={title} nodes={nodes} onSelect={onSelect} filter={filter} />
  ) : (
    <div
      className="relative size-full overflow-hidden rounded-[inherit]"
      style={{
        background: "radial-gradient(120% 90% at 25% 10%, #20252c 0%, #181b21 65%, #121418 100%)",
        boxShadow: "inset 0 0 0 1px #2c323b, inset 0 0 40px rgba(0,0,0,0.35)",
      }}
    >
      <svg
        ref={svgRef}
        viewBox={viewBox}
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
            <path d={penLine(cx, cy, b.x, b.y, `${b.section.id}-a`, 0.1)} stroke={b.color} strokeWidth={4.5} opacity={0.85} />
            <path d={penLine(cx, cy, b.x, b.y, `${b.section.id}-b`, 0.1)} stroke={b.color} strokeWidth={1.5} opacity={0.45} />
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
              const mx = (a.x + z.x) / 2 + (cx - (a.x + z.x) / 2) * 0.35;
              const my = (a.y + z.y) / 2 + (cy - (a.y + z.y) / 2) * 0.35;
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

        {/* Evidence cards: the map keeps its chalk strokes, but the content reads like a case board. */}
        {branches.flatMap((b) =>
          b.items.map((p) => {
            const isSel = selectedId === p.node.id;
            const status = STATUS_COLOR[p.node.status];
            const lines = geo ? wrap(p.node.title, geo.chars) : [];
            const cardW = geo?.cardW ?? 0;
            const cardH = geo ? Math.max(42, lines.length * geo.font * 1.1 + 20) : 0;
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
                {geo ? (
                  <>
                    <rect
                      x={p.x - cardW / 2}
                      y={p.y - cardH / 2}
                      width={cardW}
                      height={cardH}
                      rx={mode === "small" ? 10 : 12}
                      fill={KIND_COLOR[p.node.kind]}
                      fillOpacity={isSel ? 0.24 : 0.12}
                      stroke={status}
                      strokeWidth={isSel ? 3.2 : 2}
                      strokeDasharray={p.node.status === "proposed" ? "7 6" : undefined}
                    />
                    <circle cx={p.x - cardW / 2 + 16} cy={p.y - cardH / 2 + 16} r={4.5} fill={KIND_COLOR[p.node.kind]} />
                    <text
                      x={p.x - cardW / 2 + 28}
                      y={p.y - cardH / 2 + 20}
                      fontSize={geo.font - 3}
                      fontWeight={600}
                      fill={KIND_COLOR[p.node.kind]}
                      style={{ fontFamily: SANS }}
                    >
                      {KIND_LABEL[p.node.kind]}
                    </text>
                    <text
                      x={p.x - cardW / 2 + 16}
                      y={p.y - (lines.length - 1) * (geo.font * 0.55) + 8}
                      textAnchor="start"
                      fontSize={geo.font}
                      fontWeight={isSel ? 700 : 500}
                      fill={isSel ? "#ffffff" : INK}
                      style={{ fontFamily: SANS }}
                    >
                      {lines.map((line, i) => (
                        <tspan key={i} x={p.x - cardW / 2 + 16} dy={i === 0 ? 0 : geo.font * 1.1}>
                          {line}
                        </tspan>
                      ))}
                    </text>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </g>
            );
          }),
        )}

        {/* A long section shows its first items; the rest are counted */}
        {geo &&
          branches
            .filter((b) => b.more > 0)
            .map((b) => {
              const right = (b.items[0]?.x ?? b.x) >= b.x;
              const x = (b.items[0]?.x ?? b.x) + (right ? 18 : -18);
              return (
                <text
                  key={`more-${b.section.id}`}
                  x={x}
                  y={b.moreY + 5}
                  textAnchor={right ? "start" : "end"}
                  fontSize={geo.font - 1}
                  fill={b.color}
                  className="cursor-pointer"
                  style={{ fontFamily: SANS }}
                  onClick={() => onSelect(b.section.id)}
                >
                  +{b.more} more
                </text>
              );
            })}

        {/* Sections: structured cards in the readable board, chalk circles in the compact overview. */}
        {branches.map((b) => {
          const isSel = selectedId === b.section.id;
          const r = geo ? geo.r + (isSel ? 4 : 0) : Math.max((isSel ? 42 : 36) * 1.25, t(isSel ? 18 : 15));
          const name = SHORT[b.section.title] ?? b.section.title;
          const size = geo ? geo.font : t(14);
          const half = Math.min(geo ? 70 : t(60), name.length * size * 0.3);
          const sectionW = geo ? Math.max(112, name.length * size * 0.58 + 30) : 0;
          const sectionH = geo ? 54 : 0;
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
              {geo ? (
                <>
                  <rect x={b.x - sectionW / 2} y={b.y - sectionH / 2} width={sectionW} height={sectionH} rx={12} fill={b.color} fillOpacity={isSel ? 0.28 : 0.16} stroke={b.color} strokeWidth={isSel ? 4.5 : 3} />
                  <text x={b.x} y={b.y - 3} textAnchor="middle" fontSize={size} fontWeight={700} fill={INK} style={{ fontFamily: SANS }}>{name}</text>
                  <text x={b.x} y={b.y + 17} textAnchor="middle" fontSize={size - 3} fontWeight={600} fill={b.color} style={{ fontFamily: SANS }}>{b.total} {b.total === 1 ? "item" : "items"}</text>
                </>
              ) : (
                <>
                  <circle cx={b.x} cy={b.y} r={r + 8} fill="transparent" />
                  <path d={penCircle(b.x, b.y, r, `s-${b.section.id}`)} fill={b.color} fillOpacity={0.14} stroke={b.color} strokeWidth={isSel ? 5 : 3.6} strokeLinecap="round" strokeLinejoin="round" />
                  {isSel && <path d={penCircle(b.x, b.y, r + 7, `s2-${b.section.id}`)} fill="none" stroke={b.color} strokeWidth={2} strokeLinecap="round" opacity={0.6} />}
                  <text x={b.x} y={b.y + t(6)} textAnchor="middle" fontSize={t(17)} fontWeight={700} fill={INK} style={{ fontFamily: SANS }}>{b.total}</text>
                  <text x={b.x} y={b.y - r - size * 0.5} textAnchor="middle" fontSize={size} fontWeight={700} fill={b.color} stroke={HALO} strokeWidth={t(3)} paintOrder="stroke" strokeLinejoin="round" style={{ fontFamily: SANS }}>{name}</text>
                  <path d={penLine(b.x - half, b.y - r - size * 0.3, b.x + half, b.y - r - size * 0.3, `u-${b.section.id}`, 0.05)} fill="none" stroke={b.color} strokeWidth={2.4} strokeLinecap="round" opacity={0.8} />
                </>
              )}
            </g>
          );
        })}

        {/* The matter, in highlighter */}
        {(() => {
          const cr = geo ? (mode === "small" ? 40 : 56) : Math.min(85, Math.max(70, t(24)));
          const chars = geo ? Math.floor((2 * cr - 12) / 7.4) : Math.max(6, Math.floor((2 * cr * ppu - 10) / 7.6));
          return (
            <g>
              <path d={penCircle(cx, cy, cr, "centre-fill")} fill="#fde047" fillOpacity={0.2} stroke="none" />
              <path d={penCircle(cx, cy, cr, "centre")} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />
              <path d={penCircle(cx, cy, cr + 6, "centre-2")} fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
              <text x={cx} y={cy + t(4.5)} textAnchor="middle" fontSize={t(13)} fontWeight={700} fill={INK} style={{ fontFamily: SANS }}>
                {clip(title, chars)}
              </text>
            </g>
          );
        })()}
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
  const kinds: CaseNodeKind[] = ["party", "fact", "allegation", "event", "issue", "law", "argument", "evidence", "question"];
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
