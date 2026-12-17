"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FileText, Loader2, Network, RotateCw, Upload, X } from "lucide-react";
import { addPapersToMatter, getCaseAnalysis, listCaseNodes, rereadPaper } from "@/app/actions";
import { useStore } from "@/lib/store";
import { uploadFilesInBatches } from "@/lib/uploadFiles";
import type { Attachment, CaseNode } from "@/lib/types";
import type { ViewedDocument } from "@/components/chat/DocumentViewer";

const DocumentViewer = dynamic(() => import("@/components/chat/DocumentViewer").then((m) => m.DocumentViewer), { ssr: false });

type MatterDocument = { id: string; name: string; status: "ready" | "no_text" | "unsupported" | "failed"; pages: number; unit: "page" | "section"; note: string | null };
type Upload = { key: string; name: string; state: "uploading" | "done" | "error"; file?: Attachment; error?: string };

const STATUS_LABEL: Record<MatterDocument["status"], string> = {
  ready: "Read",
  no_text: "Scanned: no text found",
  unsupported: "Stored, not searchable",
  failed: "Could not be read",
};

const itemsFrom = (nodes: CaseNode[], documentId: string) => nodes.filter((n) => n.kind !== "section" && n.sources.some((s) => s.documentId === documentId)).length;

/**
 * The papers of one matter: what is in the case folder, and a place to add more. Papers added here are read by the server in the
 * background and what they say is added to the case map, so nothing else has to be done.
 */
export default function DocumentsManager({
  matterId,
  compact = false,
  onOpenDocument,
  onUpdated,
}: {
  matterId: string;
  /** Tighter spacing, for the panel beside a chat. */
  compact?: boolean;
  /** Where a paper opens. Defaults to a viewer over this component. */
  onOpenDocument?: (doc: ViewedDocument) => void;
  /** Called when papers have been read and the case map has changed, so a map on the same screen can reload. */
  onUpdated?: () => void;
}) {
  const [documents, setDocuments] = useState<MatterDocument[] | null>(null);
  const [nodes, setNodes] = useState<CaseNode[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<{ done: number; total: number } | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [viewingHere, setViewing] = useState<ViewedDocument | null>(null);
  const viewing = onOpenDocument ? null : viewingHere;
  const openDoc = onOpenDocument ?? setViewing;
  const updated = useRef(onUpdated);
  useEffect(() => {
    updated.current = onUpdated;
  }, [onUpdated]);
  const vakil = useStore((s) => s.vakils[0]);
  const input = useRef<HTMLInputElement>(null);
  const watching = useRef(false);
  const [rereading, setRereading] = useState<string | null>(null);
  const [rereadNote, setRereadNote] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    const [docs, tree] = await Promise.all([
      fetch(`/api/documents?matterId=${encodeURIComponent(id)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { documents: [] }))
        .then((d: { documents?: MatterDocument[] }) => d.documents ?? [])
        .catch(() => [] as MatterDocument[]),
      listCaseNodes(id).catch(() => [] as CaseNode[]),
    ]);
    setDocuments(docs);
    setNodes(tree);
    return tree.filter((n) => n.kind !== "section").length;
  }, []);

  /** Reads an unreadable paper again (a scan that came back empty while the scan reader was busy), then follows the case being updated. */
  async function reread(doc: MatterDocument) {
    if (!matterId) return;
    setRereading(doc.id);
    setRereadNote(null);
    try {
      const before = await load(matterId);
      const result = await rereadPaper(doc.id);
      await load(matterId);
      if (result.status === "ready") void watch(matterId, before);
      else setRereadNote(result.note ?? "It still could not be read. Try again later, or upload a clearer copy.");
    } catch {
      setRereadNote("It could not be read again. Please try again in a few minutes.");
    } finally {
      setRereading(null);
    }
  }

  /** Follows the background read until it finishes, then shows how many items the new papers added to the case map. */
  const watch = useCallback(
    async (id: string, countBefore: number) => {
      if (watching.current) return;
      watching.current = true;
      try {
        for (let i = 0; i < 400; i++) {
          // Look often at first, then less often; do nothing while the tab is in the background.
          await new Promise((r) => setTimeout(r, Math.min(6000, 1500 + i * 400)));
          if (document.visibilityState !== "visible") continue;
          const analysis = await getCaseAnalysis(id).catch(() => null);
          const status = analysis?.caseFile?.status;
          if (status === "building") {
            const p = analysis?.caseFile?.progress;
            setReading({ done: p?.done ?? 0, total: p?.total ?? 0 });
            continue;
          }
          // Give the server a moment to put what it read into the case map, then count.
          await new Promise((r) => setTimeout(r, 1500));
          const after = await load(id);
          setReading(null);
          setAdded(Math.max(0, after - countBefore));
          updated.current?.();
          return;
        }
        setReading(null);
      } finally {
        watching.current = false;
      }
    },
    [load],
  );

  useEffect(() => {
    if (!matterId) return;
    void (async () => {
      const count = await load(matterId);
      // Opened while the papers are still being read: show it and follow it.
      const analysis = await getCaseAnalysis(matterId).catch(() => null);
      if (analysis?.caseFile?.status === "building") {
        const p = analysis.caseFile.progress;
        setReading({ done: p?.done ?? 0, total: p?.total ?? 0 });
        void watch(matterId, count);
      }
    })();
  }, [matterId, load, watch]);

  const addFiles = async (list: File[]) => {
    if (!list.length || !vakil || !matterId) return;
    setError(null);
    setAdded(null);
    const batch = list.map((f) => ({ key: `${f.name}-${f.size}-${Math.random()}`, name: f.name, state: "uploading" as const }));
    setUploads((cur) => [...batch, ...cur]);
    const { files, error: failure = "Upload failed. Please try again." } = await uploadFilesInBatches(vakil.id, list);
    setUploads((cur) =>
      cur.map((u) => {
        const index = batch.findIndex((b) => b.key === u.key);
        if (index < 0) return u;
        const file = files[index];
        return file ? { ...u, state: "done", file } : { ...u, state: "error", error: failure };
      }),
    );
    const ids = files.filter((f): f is Attachment => Boolean(f)).map((f) => f.id);
    if (!ids.length) return setError(failure);
    try {
      const before = nodes.filter((n) => n.kind !== "section").length;
      await addPapersToMatter(matterId, ids);
      await load(matterId);
      setReading({ done: 0, total: 0 });
      void watch(matterId, before);
    } catch {
      setError("The files were uploaded but could not be added to this matter. Please try again.");
    }
  };

  if (documents === null) {
    return (
      <p role="status" className="flex items-center gap-2 text-[14px] text-foreground/60">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </p>
    );
  }

  const treeItems = nodes.filter((n) => n.kind !== "section").length;

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void addFiles(Array.from(e.dataTransfer.files));
        }}
        className={`${compact ? "py-5" : "py-8"} flex flex-col items-center rounded-2xl border border-dashed px-6 text-center transition-colors ${dragging ? "border-brand bg-highlight" : "border-border"}`}
      >
        <Upload className="size-6 text-brand-readable" strokeWidth={1.5} />
        <p className="mt-3 text-[15px] text-foreground">Drop papers here, or</p>
        <button type="button" disabled={!vakil} onClick={() => input.current?.click()} className="btn-primary mt-3 h-10 px-5 text-[13.5px] disabled:opacity-60">
          Choose files
        </button>
        <input ref={input} type="file" multiple hidden onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
        <p className="mt-3 max-w-md text-[13px] leading-relaxed text-foreground/70">PDF, Word, text, and images. Lirava reads the papers in the background, so you can leave this page.</p>
      </div>

      {uploads.length > 0 && (
        <ul className="mt-4 space-y-2">
          {uploads.slice(0, 6).map((u) => (
            <li key={u.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2 text-[14px]">
              <FileText className="size-4 shrink-0 text-foreground/45" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              {u.state === "uploading" && <Loader2 className="size-4 animate-spin text-foreground/55" aria-label="Uploading" />}
              {u.state === "done" && <Check className="size-4 text-success" aria-label="Uploaded" />}
              {u.state === "error" && <span className="text-[13px] text-red-300">{u.error}</span>}
              <button type="button" onClick={() => setUploads((c) => c.filter((x) => x.key !== u.key))} className="text-foreground/55 hover:text-foreground" aria-label={`Remove ${u.name} from this list`}>
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-4 text-[13px] text-red-300">{error}</p>}

      {reading && (
        <div role="status" aria-live="polite" className="mt-5 rounded-xl border border-border bg-card px-4 py-3">
          <p className="flex items-center gap-2.5 text-[13.5px] text-foreground">
            <Loader2 className="size-4 animate-spin text-brand-readable" />
            Reading the new papers{reading.total ? `: ${reading.done} of ${reading.total} parts` : "…"}
          </p>
          {reading.total > 0 && (
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-highlight" aria-hidden>
              <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${Math.min(100, Math.round((reading.done / reading.total) * 100))}%` }} />
            </div>
          )}
        </div>
      )}
      {!reading && added !== null && (
        <p role="status" className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-highlight px-4 py-3 text-[13.5px] text-foreground/90">
          <Network className="size-4 text-brand-readable" />
          {added > 0 ? `${added} ${added === 1 ? "item was" : "items were"} added to the case map.` : "Read. Nothing new to add to the case map."}
          {!compact && <Link href={`/matters/${encodeURIComponent(matterId)}`} className="text-brand-readable hover:underline">See the case map</Link>}
        </p>
      )}

      <div className={`${compact ? "mt-6" : "mt-10"} flex items-center justify-between`}>
        <h2 className={compact ? "text-[14px] font-medium" : "font-serif text-2xl"}>In this case</h2>
        <span className="text-[13px] text-foreground/65">
          {documents?.length ?? 0} {documents?.length === 1 ? "document" : "documents"} · {treeItems} on the case map
        </span>
      </div>
      {rereadNote && <p role="status" className="mt-3 text-[13px] text-amber-300">{rereadNote}</p>}
      {documents && documents.length === 0 ? (
        <p className="mt-4 text-[13px] text-foreground/50">No papers yet. Add some above.</p>
      ) : (
        <ul className="mt-4 grid gap-2">
          {(documents ?? []).map((d) => {
            const items = itemsFrom(nodes, d.id);
            return (
              <li key={d.id} className="surface flex flex-wrap items-center gap-3 p-3.5">
                <FileText className="size-4 shrink-0 text-foreground/45" strokeWidth={1.75} />
                <button type="button" onClick={() => openDoc({ id: d.id, name: d.name })} className="min-w-0 flex-1 truncate text-left text-[14px] hover:underline">
                  {d.name}
                </button>
                <span className="w-full text-[13px] text-foreground/70 sm:w-auto sm:text-right" title={d.note ?? undefined}>
                  {d.status === "ready" ? `${d.pages} ${d.unit === "page" ? "pages" : "sections"} · ${items} on the map` : STATUS_LABEL[d.status]}
                </span>
                {(d.status === "no_text" || d.status === "failed") && (
                  <button type="button" onClick={() => void reread(d)} disabled={rereading !== null} className="tap-target btn-secondary inline-flex shrink-0 items-center gap-1.5 px-3 text-[13px] disabled:opacity-60">
                    {rereading === d.id ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCw className="size-3.5" />} Read again
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {viewing && <DocumentViewer key={viewing.id} doc={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
