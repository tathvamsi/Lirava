"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, Check, ListChecks, Loader2, Sparkles } from "lucide-react";
import { useStore } from "@/lib/store";
import { useArtifactSave } from "@/lib/artifacts/useArtifactSave";
import { parsePlan, toggleTodo } from "@/lib/plan";
import type { DocumentArtifact } from "@/lib/types";

/**
 * What a plan asks for, shown in the chat under its card: the to-dos a person has to do (tick boxes, saved into the plan),
 * and prompt suggestions for what Lirava can do now (clicking one puts it in the message box, ready to edit and send).
 */
export function PlanActions({ artifactId }: { artifactId: string }) {
  const artifact = useStore((s) => s.artifacts.find((a) => a.id === artifactId)) as DocumentArtifact | undefined;
  if (!artifact || artifact.kind !== "plan") return null;
  return <Actions key={artifact.id} artifact={artifact} />;
}

function Actions({ artifact }: { artifact: DocumentArtifact }) {
  // The latest text, shown at once; the saved copy catches up a moment later.
  const [local, setLocal] = useState<string | null>(null);
  const content = local ?? artifact.content;
  const { state, change } = useArtifactSave(artifact.id);
  const { todos, prompts } = useMemo(() => parsePlan(content), [content]);
  if (!todos.length && !prompts.length) return null;

  const done = todos.filter((t) => t.done).length;
  const tick = (line: number) => {
    const next = toggleTodo(content, line);
    if (next === content) return;
    setLocal(next);
    change(next);
  };
  const run = (text: string) => window.dispatchEvent(new CustomEvent("lirava:prompt", { detail: { text, conversationId: artifact.conversationId } }));

  return (
    <div className="mt-3 space-y-3">
      {todos.length > 0 && (
        <section aria-label="To-dos" className="rounded-xl border border-border bg-card px-4 py-3">
          <div className="mb-2 flex items-center gap-2">
            <ListChecks className="size-4 text-muted" strokeWidth={1.75} />
            <h4 className="flex-1 text-[13.5px] font-medium text-foreground">To-dos</h4>
            <span role="status" className="flex items-center gap-1 text-[12px] text-muted">
              {state === "saving" ? <Loader2 className="size-3 animate-spin" /> : state === "saved" && local !== null ? <Check className="size-3 text-success" /> : null}
              {state === "failed" ? "Could not save" : `${done} of ${todos.length} done`}
            </span>
          </div>
          <div className="space-y-0.5">
            {todos.map((t) => (
              <label key={t.line} className="flex cursor-pointer items-start gap-3 rounded-lg px-1 py-1 transition-colors hover:bg-highlight/50">
                <input type="checkbox" checked={t.done} onChange={() => tick(t.line)} className="peer sr-only" />
                <span
                  aria-hidden
                  className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand ${t.done ? "border-brand bg-brand text-brand-foreground" : "border-border"}`}
                >
                  {t.done && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className={`text-[14px] leading-snug ${t.done ? "text-foreground/50 line-through" : "text-foreground"}`}>{t.label}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      {prompts.length > 0 && (
        <section aria-label="Prompt suggestions">
          <div className="mb-2 flex items-center gap-2 px-1">
            <Sparkles className="size-4 text-muted" strokeWidth={1.75} />
            <h4 className="text-[13.5px] font-medium text-foreground">Prompt suggestions</h4>
            <span className="text-[12px] text-muted">Click one to put it in the message box</span>
          </div>
          <div className="space-y-1.5">
            {prompts.map((text, i) => (
              <button
                key={i}
                type="button"
                onClick={() => run(text)}
                className="group flex w-full items-start gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition-colors hover:border-brand/50 hover:bg-highlight/50"
              >
                <span className="min-w-0 flex-1 text-[14px] leading-snug text-foreground">{text}</span>
                <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted transition-colors group-hover:text-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
