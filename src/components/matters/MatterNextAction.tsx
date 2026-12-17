import Link from "next/link";
import { ArrowRight, CheckCircle2, FileUp, MessageSquare, ScanSearch } from "lucide-react";
import type { Matter, MatterEvent } from "@/lib/types";

type MatterDocument = {
  id: string;
  name: string;
  status: "ready" | "no_text" | "unsupported" | "failed";
  pages: number;
  unit: "page" | "section";
  note: string | null;
};

type Action = {
  eyebrow: string;
  title: string;
  detail: string;
  label: string;
  href: string;
  Icon: typeof FileUp;
};

function chooseAction(
  matter: Matter,
  matterId: string,
  documents: MatterDocument[],
  events: MatterEvent[],
  chatHref: (conversationId: string) => string | null,
): Action {
  const openCheckpoint = events.find((event) => event.type === "checkpoint" && event.status === "open");
  if (openCheckpoint) {
    return {
      eyebrow: "Waiting for you",
      title: openCheckpoint.title,
      detail: openCheckpoint.body || "Review counsel's work and decide what should happen next.",
      label: "Review decision",
      href: chatHref(openCheckpoint.conversationId ?? "") ?? `#case-file`,
      Icon: CheckCircle2,
    };
  }

  if (!documents.length) {
    return {
      eyebrow: "Next move",
      title: "Add the case papers",
      detail: "Upload the files Lirava should read before you ask about this matter.",
      label: "Add papers",
      href: `/matters/${encodeURIComponent(matterId)}/documents`,
      Icon: FileUp,
    };
  }

  const readableDocuments = documents.filter((document) => document.status === "ready").length;
  if (!readableDocuments) {
    return {
      eyebrow: "Next move",
      title: "Check the uploaded papers",
      detail: "The current files are not readable yet. Open the document folder to see what needs attention.",
      label: "Check papers",
      href: `/matters/${encodeURIComponent(matterId)}/documents`,
      Icon: FileUp,
    };
  }

  if (matter.stage === "received" || matter.stage === "reviewing" || !matter.stage) {
    return {
      eyebrow: "Next move",
      title: "Review the case readout",
      detail: "Lirava has read the papers. Confirm the people, case type, and side before deeper work begins.",
      label: "Open readout",
      href: "#case-analysis",
      Icon: ScanSearch,
    };
  }

  return {
    eyebrow: "Keep working",
    title: "Open the matter chat",
    detail: "Continue research, drafting, or follow-up with the papers and case context in reach.",
    label: "Open chat",
    href: `#matter-chats`,
    Icon: MessageSquare,
  };
}

export default function MatterNextAction({
  matter,
  matterId,
  documents,
  events,
  chatHref,
}: {
  matter: Matter;
  matterId: string;
  documents: MatterDocument[];
  events: MatterEvent[];
  chatHref: (conversationId: string) => string | null;
}) {
  const action = chooseAction(matter, matterId, documents, events, chatHref);
  const Icon = action.Icon;

  return (
    <section id="matter-overview" aria-labelledby="next-action-heading" className="surface-operational mt-8 scroll-mt-20 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand-readable">
            <Icon className="size-5" strokeWidth={1.7} />
          </span>
          <div className="min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-[0.08em] text-brand-readable">{action.eyebrow}</p>
            <h2 id="next-action-heading" className="mt-1 font-serif text-xl tracking-[-0.025em] text-foreground">{action.title}</h2>
        <p className="mt-1 max-w-2xl text-[14px] leading-relaxed text-foreground/70">{action.detail}</p>
          </div>
        </div>
        <Link href={action.href} className="btn-secondary inline-flex h-10 shrink-0 items-center justify-center gap-2 px-3 text-[13px]">
          {action.label}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
