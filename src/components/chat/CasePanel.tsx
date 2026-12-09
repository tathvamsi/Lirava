"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getMatterFile } from "@/app/actions";
import CaseBrain from "@/components/matters/CaseBrain";

/**
 * The case beside the chat: just the case map, with a button to add to it. Everything else about the matter (papers, dates,
 * approvals) lives on the matter page, so this stays quiet.
 */
export function CasePanel({
  matterId,
  onOpenDocument,
  onClose,
  width,
}: {
  matterId: string | null;
  /** Opens one of the matter's papers in the board beside the chat (at a page, when there is one). */
  onOpenDocument: (doc: { id: string; name: string; page?: number }) => void;
  onClose: () => void;
  width: number;
}) {
  const [title, setTitle] = useState("This case");
  useEffect(() => {
    if (!matterId) return;
    let active = true;
    void getMatterFile(matterId)
      .then((f) => active && f && setTitle(f.matter.title))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [matterId]);

  return (
    <aside
      aria-label="Case map"
      style={{ ["--case-width" as string]: `${width}px` }}
      className="fixed inset-0 z-40 flex min-h-0 flex-col bg-background lg:static lg:z-auto lg:w-[var(--case-width)] lg:shrink-0 lg:border-l lg:border-border"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
        <p className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground">Case map</p>
        <button type="button" onClick={onClose} aria-label="Close case map" className="btn-quiet size-8 shrink-0 p-0">
          <X className="size-4" />
        </button>
      </div>
      {matterId ? (
        <CaseBrain variant="panel" matterId={matterId} title={title} onOpenDocument={onOpenDocument} />
      ) : (
        <p className="p-6 text-[13.5px] text-foreground/60">This chat is not part of a matter yet. Add it to a matter to see its case map here.</p>
      )}
    </aside>
  );
}
