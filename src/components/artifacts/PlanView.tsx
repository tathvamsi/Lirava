"use client";

import { useMemo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { DocumentArtifact } from "@/lib/types";
import { parsePlan, planBody } from "@/lib/plan";

/**
 * Artifact mode: a plan or strategy laid out as sections the lawyer can follow. Its to-dos and the prompts Lirava can run are
 * not here: they are shown in the chat under the plan card (see chat/PlanActions.tsx), where they can be ticked and run.
 */
export function PlanView({ artifact }: { artifact: DocumentArtifact }) {
  const plan = useMemo(() => parsePlan(artifact.content), [artifact.content]);
  const sections = planBody(plan.sections);

  return (
    <div className="h-full min-w-0 overflow-y-auto overflow-x-hidden bg-background p-3 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[760px]">
        <header className="mb-5">
          <h2 className="text-[22px] font-semibold leading-snug tracking-tight text-foreground">{plan.title || artifact.title}</h2>
        </header>

        <div className="space-y-3">
          {sections.map((section, si) => (
            <section key={si} className="rounded-2xl border border-border bg-card px-4 py-4 sm:px-5">
              {section.heading && (
                <h3 className="mb-2.5 flex items-center gap-2.5 text-[14.5px] font-semibold text-foreground">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-highlight text-[11px] font-medium text-highlight-foreground">{si + 1}</span>
                  {section.heading}
                </h3>
              )}
              <div className="space-y-1.5">
                {section.chunks.map((chunk, ci) =>
                  chunk.kind === "text" ? (
                    <div key={ci} className="dot-prose text-[14px]">
                      <Markdown remarkPlugins={[remarkGfm]}>{chunk.text}</Markdown>
                    </div>
                  ) : null,
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
