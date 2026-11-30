"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, FileText, Loader2, Upload, X } from "lucide-react";
import { addPapersToMatter, createMatter } from "@/app/actions";
import { useStore } from "@/lib/store";
import type { Attachment } from "@/lib/types";

type FileUpload = { key: string; name: string; state: "uploading" | "done" | "error"; file?: Attachment; error?: string };

/**
 * Starting a matter takes nothing but the papers. Counsel reads them and works out the rest (who the parties are, the court,
 * the kind of case, the dates), then asks which side we are on.
 */
export default function HandoverWizard() {
  const router = useRouter();
  const vakil = useStore((s) => s.vakils[0]);
  const [uploads, setUploads] = useState<FileUpload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const uploading = uploads.some((u) => u.state === "uploading");
  const ready = uploads.filter((u) => u.state === "done" && u.file);

  const addFiles = async (list: File[]) => {
    if (!list.length || !vakil) return;
    setError(null);
    const batch = list.map((f) => ({ key: `${f.name}-${f.size}-${Math.random()}`, name: f.name, state: "uploading" as const }));
    setUploads((current) => [...current, ...batch]);
    const form = new FormData();
    for (const f of list) form.append("file", f);
    let files: Attachment[] | undefined;
    let failure = "Upload failed. Check your connection and try again.";
    try {
      const response = await fetch(`/api/vakils/${vakil.id}/files`, { method: "POST", body: form });
      const data = (await response.json().catch(() => ({}))) as { files?: Attachment[]; error?: string };
      if (response.ok) files = data.files;
      else failure = data.error ?? "Upload failed";
    } catch {
      /* keep the default message */
    }
    setUploads((current) =>
      current.map((u) => {
        const index = batch.findIndex((b) => b.key === u.key);
        if (index < 0) return u;
        const file = files?.[index];
        return file ? { ...u, state: "done", file } : { ...u, state: "error", error: failure };
      }),
    );
  };

  const analyse = async () => {
    if (!vakil || !ready.length || uploading) return;
    setSubmitting(true);
    setError(null);
    try {
      // No name yet: the matter is named after what the papers show.
      const matter = await createMatter({ title: "" });
      // The papers go into the matter and are read in the background on the matter page: no chat is started.
      await addPapersToMatter(matter.id, ready.map((u) => u.file!.id));
      router.push(`/matters/${encodeURIComponent(matter.id)}?created=1`);
    } catch {
      setError("We could not create the matter. Nothing was lost. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-5 py-8 sm:px-8 sm:py-14">
      <Link href="/matters" className="inline-flex items-center gap-2 text-[13px] text-foreground/60 transition-colors hover:text-foreground">
        <ArrowLeft className="size-4" /> All matters
      </Link>
      <p className="mt-8 text-[13px] font-medium text-brand-readable">New matter</p>
      <h1 className="mt-2 font-serif text-4xl tracking-[-0.04em] text-foreground sm:text-5xl">Start a matter.</h1>
      <blockquote className="mt-4 border-l-2 border-brand pl-4 font-serif text-[19px] leading-snug text-foreground/80">
        Upload files, sit back and relax, let Lirava look into the files.
      </blockquote>

      <div
        onDragOver={(e) => (e.preventDefault(), setDragging(true))}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => (e.preventDefault(), setDragging(false), void addFiles(Array.from(e.dataTransfer.files)))}
        className={`mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-14 text-center transition-colors ${dragging ? "border-brand bg-highlight" : "border-border"}`}
      >
        <Upload className="size-7 text-brand-readable" strokeWidth={1.5} />
        <p className="mt-3 text-[15px] text-foreground">Drop the case papers here, or</p>
        <button type="button" onClick={() => fileInput.current?.click()} disabled={!vakil} className="btn-secondary mt-3 h-9 px-4 text-[13px]">
          Choose files
        </button>
        <input ref={fileInput} type="file" multiple className="sr-only" aria-label="Choose files" onChange={(e) => (void addFiles(Array.from(e.target.files ?? [])), (e.target.value = ""))} />
        <p className="mt-3 text-[12px] text-foreground/55">FIR, charge sheet, statements, notices, orders. PDF, Word or images.</p>
      </div>

      {uploads.length > 0 && (
        <ul className="mt-5 space-y-2">
          {uploads.map((u) => (
            <li key={u.key} className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-[13.5px]">
              <FileText className="size-4 shrink-0 text-foreground/55" strokeWidth={1.75} />
              <span className="min-w-0 flex-1 truncate">{u.name}</span>
              {u.state === "uploading" && <Loader2 className="size-4 animate-spin text-foreground/55" aria-label="Uploading" />}
              {u.state === "done" && <Check className="size-4 text-success" aria-label="Uploaded" />}
              {u.state === "error" && <span className="text-[12px] text-destructive">{u.error}</span>}
              <button type="button" onClick={() => setUploads((c) => c.filter((x) => x.key !== u.key))} className="text-foreground/55 hover:text-foreground" aria-label={`Remove ${u.name}`}>
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="mt-5 text-[13px] text-destructive">{error}</p>}

      <div className="mt-8 flex items-center gap-4">
        <button type="button" onClick={() => void analyse()} disabled={submitting || uploading || !ready.length || !vakil} className="btn-primary inline-flex h-11 items-center gap-2 px-6 text-[14px] disabled:opacity-60">
          {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
          {submitting ? "Starting…" : "Analyse the case"}
        </button>
        <p className="text-[12.5px] text-foreground/55">Lirava finds the parties, court, dates and kind of case, then asks which side we are on.</p>
      </div>
    </main>
  );
}
