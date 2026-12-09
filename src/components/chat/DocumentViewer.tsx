"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileText, Loader2, X } from "lucide-react";

export type ViewedDocument = { id: string; name: string; page?: number };

type TextDoc = { name: string; unit: string; pages: Array<{ page: number; text: string }> };

/**
 * A case paper opened over the chat, so reading it does not take the lawyer out of the conversation. PDFs and images are shown as
 * they are; every paper can also be read as the text Lirava extracted from it (the only view a Word file or an OCR'd scan has).
 * A native modal <dialog>: the page behind goes inert, Esc and a click outside close it, and focus returns to what opened it.
 */
export function DocumentViewer({ doc, onClose, variant = "dialog", width }: { doc: ViewedDocument; onClose: () => void; variant?: "dialog" | "panel"; width?: number }) {
  const panel = variant === "panel";
  const ref = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [original, setOriginal] = useState<{ url: string; kind: "pdf" | "image" } | null>(null);
  const [text, setText] = useState<TextDoc | null>(null);
  const [tab, setTab] = useState<"original" | "text">("original");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const dialog = ref.current;
    if (!panel && dialog && !dialog.open) dialog.showModal();
  }, [panel]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    const id = encodeURIComponent(doc.id);
    // The file is fetched with the person's session and shown from memory, so it renders in the frame whatever the server's
    // security headers say about the file itself.
    const file = fetch(`/api/files/${id}`, { cache: "no-store" })
      .then(async (r) => (r.ok ? r.blob() : null))
      .catch(() => null);
    const extracted = fetch(`/api/documents/${id}/text`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<TextDoc>) : null))
      .catch(() => null);
    void Promise.all([file, extracted]).then(([blob, t]) => {
      if (!active) return;
      let showable: "pdf" | "image" | null = null;
      if (blob && blob.type === "application/pdf") showable = "pdf";
      else if (blob && blob.type.startsWith("image/") && blob.type !== "image/svg+xml") showable = "image";
      if (blob && showable) {
        objectUrl = URL.createObjectURL(blob);
        setOriginal({ url: objectUrl, kind: showable });
      }
      setText(t);
      setTab(showable ? "original" : "text");
      setState(showable || t ? "ready" : "error");
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.id]);

  // Reading as text: bring the cited page into view.
  useEffect(() => {
    if (tab !== "text" || !doc.page) return;
    (panel ? bodyRef.current : ref.current)?.querySelector(`[data-page="${doc.page}"]`)?.scrollIntoView({ block: "start" });
  }, [tab, text, doc.page, panel]);

  const dismiss = async () => {
    if (panel) return onClose();
    const dialog = ref.current;
    if (!dialog || !dialog.open || dialog.hasAttribute("data-closing")) return;
    dialog.setAttribute("data-closing", "");
    const running = dialog.getAnimations().map((animation) => animation.finished);
    if (running.length) await Promise.race([Promise.allSettled(running), new Promise((resolve) => setTimeout(resolve, 400))]);
    if (dialog.isConnected && dialog.open) dialog.close();
  };

  const closeOnBackdrop = (event: React.MouseEvent<HTMLDialogElement>) => {
    if ("closedBy" in HTMLDialogElement.prototype || event.target !== event.currentTarget) return;
    const box = event.currentTarget.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) void dismiss();
  };

  const tabClass = (active: boolean) => `h-8 rounded-lg px-3 text-[12.5px] transition-colors ${active ? "bg-highlight font-medium text-foreground" : "text-muted hover:text-foreground"}`;

  const inner = (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
        <FileText className="size-4 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
        <h1 id="document-viewer-title" className="min-w-0 flex-1 truncate text-[14.5px] font-medium text-foreground">
          {doc.name}
          {doc.page ? <span className="ml-2 font-mono text-[12px] font-normal text-muted">p. {doc.page}</span> : null}
        </h1>
        {state === "ready" && original && text && (
          <div className="flex shrink-0 gap-1" role="tablist" aria-label="View">
            <button type="button" role="tab" aria-selected={tab === "original"} onClick={() => setTab("original")} className={tabClass(tab === "original")}>Document</button>
            <button type="button" role="tab" aria-selected={tab === "text"} onClick={() => setTab("text")} className={tabClass(tab === "text")}>Text</button>
          </div>
        )}
        <a href={`/api/files/${encodeURIComponent(doc.id)}${doc.page ? `#page=${doc.page}` : ""}`} target="_blank" rel="noopener noreferrer" className="btn-quiet inline-flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-[12.5px]" title="Open in a new tab">
          <ExternalLink className="size-3.5" /> <span className="hidden sm:inline">New tab</span>
        </a>
        <button type="button" onClick={() => void dismiss()} aria-label="Close document" className="btn-quiet size-8 shrink-0 p-0">
          <X className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden bg-card">
        {state === "loading" && (
          <p role="status" className="flex h-full items-center justify-center gap-2 text-[13.5px] text-muted">
            <Loader2 className="size-4 animate-spin" /> Opening the document…
          </p>
        )}
        {state === "error" && <p className="p-8 text-center text-[13.5px] text-muted">This document could not be opened. Try the new tab link above.</p>}
        {state === "ready" && tab === "original" && original?.kind === "pdf" && (
          <iframe title={doc.name} src={`${original.url}${doc.page ? `#page=${doc.page}` : ""}`} className="size-full border-0 bg-white" />
        )}
        {state === "ready" && tab === "original" && original?.kind === "image" && (
          <div className="flex size-full items-center justify-center overflow-auto p-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- a blob from memory, not a static asset */}
            <img src={original.url} alt={doc.name} className="max-h-full max-w-full object-contain" />
          </div>
        )}
        {state === "ready" && tab === "text" && (
          <div className="soli-chat-scrollbar h-full overflow-y-auto px-6 py-5">
            {text && text.pages.length > 0 ? (
              <>
                <p className="mb-4 text-[12px] text-muted">The text Lirava read from this paper. Check it against the original before relying on it.</p>
                {text.pages.map((p) => (
                  <section key={p.page} data-page={p.page} className="mb-6">
                    <h2 className={`mb-1.5 font-mono text-[11.5px] uppercase tracking-wide ${p.page === doc.page ? "text-brand-readable" : "text-muted"}`}>
                      {text.unit === "page" ? "Page" : "Section"} {p.page}
                    </h2>
                    <p className="whitespace-pre-wrap text-[14px] leading-[1.75] text-foreground">{p.text}</p>
                  </section>
                ))}
              </>
            ) : (
              <p className="text-[13.5px] text-muted">No text could be read from this paper. It may be a scan; open the original in a new tab.</p>
            )}
          </div>
        )}
      </div>
    </>
  );

  if (panel) {
    return (
      <aside aria-label={`Document: ${doc.name}`} ref={bodyRef} style={{ width }} className="flex h-full min-h-0 shrink-0 flex-col border-l border-border bg-background max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:!w-full">
        {inner}
      </aside>
    );
  }
  return (
    <dialog
      ref={ref}
      {...({ closedby: "any" } as object)}
      aria-labelledby="document-viewer-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        void dismiss();
      }}
      onClick={closeOnBackdrop}
      className="source-popup document-viewer"
    >
      {inner}
    </dialog>
  );
}
