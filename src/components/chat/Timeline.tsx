"use client";

import { Children, cloneElement, createContext, isValidElement, useContext, type ComponentProps, type ReactElement, type ReactNode } from "react";
import type { Components } from "react-markdown";

/**
 * Shows a chronology as a vertical timeline instead of a table or a run of bullets. Nothing about the saved message changes: the
 * markdown renderer swaps its table / list components for these when the content is clearly a dated sequence (a table whose first
 * column is a date, or a list whose every item starts with a date). Any other table or list is drawn as before.
 */

// ── Dates ────────────────────────────────────────────────────────────────────

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NUM_DATE = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/; // 16/08/2025: day first, as written in India
const DMY_DATE = /^\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\.?,?\s+\d{4}/; // 16 August 2025
const MDY_DATE = /^[A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}/; // August 16, 2025
const LEAD_DATE = [NUM_DATE, DMY_DATE, MDY_DATE];

/** The date a text begins with, as written, or null. */
export function leadingDate(text: string): string | null {
  const t = text.replace(/^[\s*_#>•-]+/, "");
  for (const re of LEAD_DATE) {
    const m = re.exec(t);
    if (m) return m[0];
  }
  return null;
}

/** A calendar day (UTC midnight), or null when the text is not a date this can read. */
function parseDay(text: string): number | null {
  const s = text.trim();
  const num = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (num) {
    let year = Number(num[3]);
    if (year < 100) year += 2000;
    return validDay(year, Number(num[2]), Number(num[1]));
  }
  const dmy = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(s);
  if (dmy) return validDay(Number(dmy[3]), MONTHS.indexOf(dmy[2].slice(0, 3).toLowerCase()) + 1, Number(dmy[1]));
  const mdy = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(s);
  if (mdy) return validDay(Number(mdy[3]), MONTHS.indexOf(mdy[1].slice(0, 3).toLowerCase()) + 1, Number(mdy[2]));
  return null;
}

function validDay(year: number, month: number, day: number): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return Date.UTC(year, month - 1, day);
}

/** "3 days later", "2 months later", "same day". Negative gaps (events listed out of order) are not described. */
function gapLabel(from: number, to: number): string | null {
  const days = Math.round((to - from) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return "same day";
  if (days === 1) return "next day";
  if (days < 60) return `${days} days later`;
  if (days < 730) return `${Math.round(days / 30.4)} months later`;
  return `${(days / 365.25).toFixed(1).replace(/\.0$/, "")} years later`;
}

// ── Reading the parsed markdown ──────────────────────────────────────────────

type HastNode = { type?: string; tagName?: string; value?: string; children?: HastNode[] };

function hastText(node: HastNode | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.value ?? "";
  return (node.children ?? []).map(hastText).join("");
}

const elements = (node: HastNode | undefined, tag?: string) => (node?.children ?? []).filter((c) => c.type === "element" && (!tag || c.tagName === tag));

/** Header labels of a table, and whether its first column holds dates. */
function readTable(node: HastNode | undefined): { labels: string[]; dated: boolean } | null {
  const head = elements(elements(node, "thead")[0], "tr")[0];
  const labels = elements(head).map((c) => hastText(c).trim());
  const body = elements(node, "tbody")[0];
  const rows = elements(body, "tr");
  if (!labels.length || rows.length < 2) return null;
  const firstColumn = rows.map((r) => hastText(elements(r)[0]).trim());
  const headerSaysDate = /^(date|dates|when|day|time|period|year)\b/i.test(labels[0]);
  const valuesAreDates = firstColumn.filter((v) => leadingDate(v) !== null || /^\d{4}$/.test(v)).length >= Math.ceil(firstColumn.length * 0.6);
  return headerSaysDate || valuesAreDates ? { labels, dated: true } : null;
}

/** True when every item of a list begins with a date (and there are at least two). */
function isDatedList(node: HastNode | undefined): boolean {
  const items = elements(node, "li");
  return items.length >= 2 && items.every((li) => leadingDate(hastText(li).trim()) !== null);
}

// ── Pieces ───────────────────────────────────────────────────────────────────

type Mode = { kind: "table"; labels: string[] } | { kind: "list" };
const TimelineMode = createContext<Mode | null>(null);
/** For each row / item node, how long after the one before it. Worked out from the parsed markdown, so rendering twice gives the same result. */
const Gaps = createContext<Map<HastNode, string | null>>(new Map());

function gapsFor(rows: HastNode[], dateOf: (row: HastNode) => string): Map<HastNode, string | null> {
  const map = new Map<HastNode, string | null>();
  let last: number | null = null;
  for (const row of rows) {
    const day = parseDay(dateOf(row));
    map.set(row, day !== null && last !== null ? gapLabel(last, day) : null);
    if (day !== null) last = day;
  }
  return map;
}

function Rail({ children }: { children: ReactNode }) {
  return (
    <ol data-answer-block="timeline" aria-label="Chronology" className="not-prose relative my-3 list-none space-y-0 p-0">
      {children}
    </ol>
  );
}

function Entry({ date, gap, children, details }: { date: ReactNode; gap: string | null; children: ReactNode; details?: { label: string; value: ReactNode }[] }) {
  return (
    <li className="group relative m-0 grid grid-cols-[auto_1fr] gap-x-3.5 p-0 pb-4 last:pb-0">
      <div className="relative flex w-3 justify-center">
        <span className="absolute top-[7px] size-2.5 rounded-full border-2 border-brand bg-background" aria-hidden />
        <span className="absolute top-[22px] -bottom-[7px] w-px bg-border group-last:hidden" aria-hidden />
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <span className="text-[13px] font-semibold leading-[1.4] tracking-[0.01em] text-foreground">{date}</span>
          {gap && <span className="text-[11px] text-muted">{gap}</span>}
        </div>
        <div className="mt-0.5 text-[14.5px] leading-[1.55] text-foreground/90 [&_p]:m-0 [&_p+p]:mt-1.5">{children}</div>
        {details && details.length > 0 && (
          <dl className="mt-1 space-y-0.5 text-[12.5px] leading-[1.45] text-foreground/65">
            {details.map((d) => (
              <div key={d.label} className="flex gap-1.5">
                <dt className="shrink-0 font-medium">{d.label}:</dt>
                <dd className="m-0 min-w-0 break-words">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </li>
  );
}

const plainText = (node: ReactNode): string =>
  Children.toArray(node)
    .map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement(c) ? plainText((c.props as { children?: ReactNode }).children) : ""))
    .join("");

/** Removes the leading date (and the separator after it) from list-item content, so the date is shown once, as the label. */
function stripLead(nodes: ReactNode, lead: string): { out: ReactNode[]; done: boolean } {
  const out: ReactNode[] = [];
  let done = false;
  for (const child of Children.toArray(nodes)) {
    if (done) {
      out.push(child);
    } else if (typeof child === "string") {
      const t = child.trimStart();
      if (t.startsWith(lead)) {
        done = true;
        const rest = t.slice(lead.length).replace(/^[\s:–—\-,)]+/, "");
        if (rest) out.push(rest);
      } else if (t.trim() === "") {
        continue;
      } else {
        done = true;
        out.push(child);
      }
    } else if (isValidElement(child)) {
      const props = child.props as { children?: ReactNode };
      const inner = stripLead(props.children, lead);
      done = inner.done;
      if (inner.out.length) out.push(cloneElement(child as ReactElement<{ children?: ReactNode }>, { children: inner.out }));
    } else {
      out.push(child);
    }
  }
  return { out, done };
}

type ElementProps = { node?: HastNode; children?: ReactNode };

function TimelineTable({ node, children }: ElementProps) {
  const info = readTable(node);
  if (!info) return <div className="my-3 overflow-x-auto"><table>{children}</table></div>;
  return (
    <TimelineMode.Provider value={{ kind: "table", labels: info.labels }}>
      <Gaps.Provider value={gapsFor(elements(elements(node, "tbody")[0], "tr"), (r) => hastText(elements(r)[0]).trim())}>
        <Rail>{children}</Rail>
      </Gaps.Provider>
    </TimelineMode.Provider>
  );
}

function TimelineList({ node, children, ordered }: ElementProps & { ordered: boolean }) {
  if (!isDatedList(node)) return ordered ? <ol>{children}</ol> : <ul>{children}</ul>;
  return (
    <TimelineMode.Provider value={{ kind: "list" }}>
      <Gaps.Provider value={gapsFor(elements(node, "li"), (li) => leadingDate(hastText(li).trim()) ?? "")}>
        <Rail>{children}</Rail>
      </Gaps.Provider>
    </TimelineMode.Provider>
  );
}

function TimelineRow({ node, children }: ElementProps) {
  const mode = useContext(TimelineMode);
  const gaps = useContext(Gaps);
  if (!mode) return <tr>{children}</tr>;
  const cells = Children.toArray(children).map((c) => (isValidElement(c) ? (c.props as { children?: ReactNode }).children : c));
  const gap = (node && gaps.get(node)) || null;
  const [, event, ...rest] = cells;
  const labels = mode.kind === "table" ? mode.labels : [];
  const details = rest
    .map((value, i) => ({ label: labels[i + 2] || "", value }))
    .filter((d) => d.label && plainText(d.value).trim() !== "" && plainText(d.value).trim() !== "-");
  return (
    <Entry date={cells[0]} gap={gap} details={details}>
      {event}
    </Entry>
  );
}

function TimelineItem({ node, children }: ElementProps) {
  const mode = useContext(TimelineMode);
  const gaps = useContext(Gaps);
  if (!mode) return <li>{children}</li>;
  const lead = leadingDate(hastText(node).trim()) ?? "";
  const gap = (node && gaps.get(node)) || null;
  const body = stripLead(children, lead).out;
  return (
    <Entry date={lead} gap={gap}>
      {body}
    </Entry>
  );
}

/** Components to merge into the markdown renderer's `components`. */
export const timelineComponents: Components = {
  table: (p: ComponentProps<"table"> & ElementProps) => <TimelineTable node={p.node as HastNode} {...{ children: p.children }} />,
  thead: (p: ComponentProps<"thead">) => <TimelineHead>{p.children}</TimelineHead>,
  tbody: (p: ComponentProps<"tbody">) => <TimelineBody>{p.children}</TimelineBody>,
  tr: (p: ComponentProps<"tr"> & ElementProps) => <TimelineRow node={p.node as HastNode}>{p.children}</TimelineRow>,
  ul: (p: ComponentProps<"ul"> & ElementProps) => <TimelineList node={p.node as HastNode} ordered={false}>{p.children}</TimelineList>,
  ol: (p: ComponentProps<"ol"> & ElementProps) => <TimelineList node={p.node as HastNode} ordered>{p.children}</TimelineList>,
  li: (p: ComponentProps<"li"> & ElementProps) => <TimelineItem node={p.node as HastNode}>{p.children}</TimelineItem>,
};

function TimelineHead({ children }: { children?: ReactNode }) {
  return useContext(TimelineMode)?.kind === "table" ? null : <thead>{children}</thead>;
}

function TimelineBody({ children }: { children?: ReactNode }) {
  return useContext(TimelineMode)?.kind === "table" ? <>{children}</> : <tbody>{children}</tbody>;
}
