"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUp, Clock3 } from "lucide-react";
import { startConversation } from "@/app/actions";
import { getClientMatters } from "@/lib/client-cache";
import { markRead, useStore } from "@/lib/store";
import type { Matter } from "@/lib/types";

function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function Home({ initialUser }: { initialUser?: { name: string } }) {
  const router = useRouter();
  const vakils = useStore((s) => s.vakils);
  const loaded = useStore((s) => s.loaded);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const firstName = initialUser?.name?.trim().split(/\s+/)[0] ?? "";
  const [resumeMatter, setResumeMatter] = useState<Matter | null>(null);

  useEffect(() => {
    let active = true;
    void getClientMatters()
      .then((items) => {
        if (!active) return;
        const matters = items.filter((matter) => matter.status !== "Archived");
        const today = localDateKey();
        const attention = matters
          .filter((matter) => matter.status === "On hold" || Boolean(matter.nextDate && matter.nextDate < today))
          .sort((a, b) => (a.nextDate || "9999-12-31").localeCompare(b.nextDate || "9999-12-31"))[0];
        const upcoming = matters
          .filter((matter) => matter.nextDate && matter.nextDate >= today)
          .sort((a, b) => (a.nextDate || "9999-12-31").localeCompare(b.nextDate || "9999-12-31"))[0];
        setResumeMatter(attention ?? upcoming ?? [...matters].sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const target = vakils[0];

  const submit = () => {
    const value = text.trim();
    if (!value || !target) return;
    setText("");
    start(async () => {
      const res = await startConversation(target.id, value, [], undefined, undefined, undefined);
      markRead(target.id);
      const canonicalId = target.id;
      const convId = res?.conversationId || (typeof res === "string" ? res : "");
      router.push(convId ? `/vakil/${canonicalId}?c=${convId}` : `/vakil/${canonicalId}`);
    });
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="animate-page-rise mx-auto flex min-h-full w-full max-w-[880px] flex-col justify-center px-4 py-12 sm:px-8 sm:py-16">
        <header className="mb-8 text-center sm:mb-10">
          <h1 className="font-serif text-[38px] font-semibold leading-[1.05] tracking-[-0.05em] text-foreground sm:text-[52px]">
            {firstName ? `Welcome back, ${firstName}.` : "Welcome back."}
          </h1>
        </header>

        <section aria-label="Ask Lirava">
          <div className="w-full">
            <div className="composer-shell rounded-2xl bg-card px-4 pt-3 pb-2 ring-1 ring-border/70 transition-shadow focus-within:ring-brand/45 sm:px-5">
              <textarea
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder={target ? "Message Lirava…" : loaded ? "Start a conversation from the sidebar" : "Loading…"}
                className="max-h-60 min-h-[48px] w-full resize-none border-0 bg-transparent px-1 py-2 text-[16px] leading-[1.5] tracking-default outline-none [field-sizing:content] placeholder:text-foreground/35"
              />
              <div className="flex items-center gap-2 pb-1">
                <button
                  className="ml-auto flex size-9 shrink-0 items-center justify-center text-foreground transition-opacity hover:opacity-70 disabled:cursor-not-allowed disabled:text-foreground/30"
                  disabled={pending || !text.trim()}
                  onClick={submit}
                  aria-label="Send"
                >
                  <ArrowUp className="size-4" strokeWidth={2.25} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {resumeMatter && (
          <Link
            href={`/matters/${encodeURIComponent(resumeMatter.id)}`}
            className="mt-4 flex min-h-11 items-center gap-2 rounded-xl border border-border/80 bg-card/60 px-3 py-2 text-[13px] text-foreground/70 transition-colors hover:border-brand/40 hover:bg-card sm:px-4"
          >
            <Clock3 className="size-4 shrink-0 text-brand-readable" />
            <span className="shrink-0 font-medium text-foreground">Continue matter</span>
            <span className="min-w-0 flex-1 truncate text-foreground/55">{resumeMatter.title}</span>
            <ArrowRight className="size-4 shrink-0 text-brand-readable" />
          </Link>
        )}
      </div>
    </div>
  );
}
