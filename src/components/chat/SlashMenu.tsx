"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeftRight, BadgeCheck, CalendarClock, FilePenLine, FileText, Gavel, ListOrdered, MessageSquareQuote } from "lucide-react";
import type { SlashCommand } from "@/lib/slashCommands";

const ICONS = { Gavel, CalendarClock, ListOrdered, FilePenLine, MessageSquareQuote, ArrowLeftRight, BadgeCheck, FileText } as const;

/** The id of option `index`, used by the message box's aria-activedescendant. */
export const slashOptionId = (listId: string, index: number) => `${listId}-opt-${index}`;

/**
 * The list of slash commands shown above the message box. Focus stays in the box: it is a listbox the box points to
 * (aria-controls and aria-activedescendant), so typing, arrow keys and Enter all keep working.
 */
export function SlashMenu({
  id,
  commands,
  active,
  hasMatter,
  onHover,
  onPick,
}: {
  id: string;
  commands: readonly SlashCommand[];
  active: number;
  hasMatter: boolean;
  onHover: (index: number) => void;
  onPick: (command: SlashCommand) => void;
}) {
  const activeRef = useRef<HTMLLIElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ up: boolean; maxHeight: number }>({ up: true, maxHeight: 288 });
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // In a conversation the box is at the bottom and the list opens upward. On the new-chat screen the box sits near the top, so the list
  // opens downward instead. Either way it only uses the room on its side of the box.
  useLayoutEffect(() => {
    const place = () => {
      const box = rootRef.current?.parentElement?.getBoundingClientRect();
      if (!box) return;
      const above = box.top - 72; // the page header
      const below = window.innerHeight - box.bottom - 16;
      const up = above >= 220 || above >= below;
      setFit({ up, maxHeight: Math.max(132, Math.min(288, (up ? above : below) - 56)) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [commands.length]);

  return (
    <div ref={rootRef} className={`absolute inset-x-0 z-30 overflow-hidden rounded-2xl border border-border bg-popover shadow-lg ${fit.up ? "bottom-full mb-2" : "top-full mt-2"}`}>
      <ul id={id} role="listbox" aria-label="Commands" style={{ maxHeight: fit.maxHeight }} className="overflow-y-auto p-1.5">
        {commands.map((c, i) => {
          const Icon = ICONS[c.icon];
          const locked = c.needsMatter && !hasMatter;
          const selected = i === active;
          return (
            <li
              key={c.name}
              id={slashOptionId(id, i)}
              ref={selected ? activeRef : undefined}
              role="option"
              aria-selected={selected}
              aria-disabled={locked || undefined}
              // mousedown, not click, so the message box keeps focus and the text is not lost
              onMouseDown={(e) => {
                e.preventDefault();
                if (!locked) onPick(c);
              }}
              onMouseMove={() => onHover(i)}
              className={`flex items-center gap-3 rounded-xl px-2.5 py-2 text-[14px] ${locked ? "cursor-not-allowed" : "cursor-pointer"} ${selected ? "bg-highlight" : ""}`}
            >
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-foreground/70 ${locked ? "opacity-45" : ""}`}>
                <Icon className="size-4" strokeWidth={1.75} />
              </span>
              <span className={`min-w-0 flex-1 ${locked ? "opacity-55" : ""}`}>
                <span className="block font-medium text-foreground">/{c.name}</span>
                <span className="block truncate text-[12.5px] text-muted">{c.description}</span>
              </span>
              {locked && (
                <span className="shrink-0 rounded-md border border-border px-1.5 py-0.5 text-[11px] text-muted" title="Open a matter to use this command">
                  Needs a matter
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="border-t border-border px-3 py-1.5 text-[11.5px] text-foreground/55">↑ ↓ to move · Enter or Tab to choose · Esc to close</p>
    </div>
  );
}
