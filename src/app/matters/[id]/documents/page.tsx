"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { getMatterFile } from "@/app/actions";
import DocumentsManager from "@/components/matters/DocumentsManager";

/** The papers of one matter on a page of their own: the same list and upload that sit beside the case map in a chat. */
export default function MatterDocuments({ params }: { params: Promise<{ id: string }> }) {
  const [matterId, setMatterId] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    void params.then(({ id }) => {
      setMatterId(id);
      void getMatterFile(id).then((f) => f && setTitle(f.matter.title)).catch(() => undefined);
    });
  }, [params]);
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <Link href={`/matters/${encodeURIComponent(matterId)}`} className="inline-flex items-center gap-2 text-[13px] text-foreground/55 hover:text-foreground">
        <ArrowLeft className="size-4" /> {title ?? "Matter"}
      </Link>
      <h1 className="mt-8 font-serif text-4xl tracking-[-0.04em] text-foreground">Documents</h1>
      <p className="mt-2 text-[14px] text-foreground/55">The papers in this case folder. Add more and Lirava reads them and updates the case map.</p>
      <div className="mt-8">{matterId && <DocumentsManager matterId={matterId} />}</div>
    </div>
  );
}
