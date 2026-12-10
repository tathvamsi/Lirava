"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getMatterFile } from "@/app/actions";
import CaseBrain from "@/components/matters/CaseBrain";
import DocumentsManager from "@/components/matters/DocumentsManager";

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
  const [tab, setTab] = useState<"map" | "documents">("map");
  // Papers read from the Documents tab add to the map, so the map reloads when they are done.
  const [mapKey, setMapKey] = useState(0);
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
      className="fixed inset-0 z-40 flex min-h-0 min-w-0 flex-col overflow-hidden bg-background lg:static lg:z-auto lg:w-[var(--case-width)] lg:shrink-0 lg:border-l lg:border-border"
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 sm:px-4">
        <div role="tablist" aria-label="Case" className="flex min-w-0 flex-1 gap-1">
          {([["map", "Case map"], ["documents", "Documents"]] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`h-10 rounded-lg px-3 text-[13px] transition-colors sm:h-8 ${tab === id ? "bg-highlight font-medium text-foreground" : "text-muted hover:text-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn-quiet size-11 shrink-0 p-0 sm:size-8">
          <X className="size-4" />
        </button>
      </div>
      {matterId ? (
        <>
          {/* Both stay mounted, so switching tabs keeps the map's selection and an upload in progress. */}
          <div className={tab === "map" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <CaseBrain variant="panel" matterId={matterId} title={title} refreshKey={mapKey} onOpenDocument={onOpenDocument} />
          </div>
          <div className={tab === "documents" ? "soli-chat-scrollbar min-h-0 flex-1 overflow-y-auto p-4" : "hidden"}>
            <DocumentsManager matterId={matterId} compact onOpenDocument={onOpenDocument} onUpdated={() => setMapKey((k) => k + 1)} />
          </div>
        </>
      ) : (
        <p className="p-6 text-[13.5px] text-foreground/60">This chat is not part of a matter yet. Add it to a matter to see its case map here.</p>
      )}
    </aside>
  );
}
