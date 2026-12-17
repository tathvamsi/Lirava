"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BriefcaseBusiness,
  CalendarDays,
  MessageSquare,
  Plus,
  Search,
  Users,
} from "lucide-react";
import { getClientMatters } from "@/lib/client-cache";
import type { Matter } from "@/lib/types";
import { useStore } from "@/lib/store";

type MatterStatus = "Active" | "On hold" | "Closed" | "Archived";
const statuses: Array<"All" | MatterStatus> = [
  "All",
  "Active",
  "On hold",
  "Closed",
  "Archived",
];

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default function MattersPage() {
  const [matters, setMatters] = useState<Matter[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof statuses)[number]>("All");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const conversations = useStore((state) => state.conversations);

  useEffect(() => {
    let active = true;
    getClientMatters()
      .then((list) => {
        if (active) setMatters(list);
      })
      .catch(() => {
        if (active) setLoadError("We could not load your matters. Please refresh the page.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleMatters = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return matters.filter(
      (matter) =>
        (status === "All" ? matter.status !== "Archived" : matter.status === status) &&
        (!needle ||
          [matter.title, matter.client, matter.court].some((value) =>
            value.toLowerCase().includes(needle),
          )),
    );
  }, [matters, query, status]);

  const count = (value: MatterStatus) =>
    matters.filter((matter) => matter.status === value).length;
  const filterCount = (value: (typeof statuses)[number]) =>
    value === "All" ? matters.filter((matter) => matter.status !== "Archived").length : count(value);

  return (
    <section className="mx-auto w-full max-w-6xl px-6 py-10 sm:px-10 sm:py-14">
      <div className="flex flex-col gap-5 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl tracking-[-0.04em] text-foreground sm:text-5xl">
            Cases &amp; Matters
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-foreground/60">
            Keep each client matter’s research, documents, conversations, and
            next steps together.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            href="/matters/new"
            className="btn-secondary inline-flex h-10 shrink-0 items-center justify-center gap-2 px-4 text-[13px]"
          >
            <Plus className="size-4" /> New matter
          </Link>
        </div>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {(["Active", "On hold", "Closed"] as MatterStatus[]).map((item) => (
          <div
            key={item}
            className="surface flex items-center justify-between p-4"
          >
            <span className="text-[13px] text-foreground/60">
              {item} matters
            </span>
            <span className="font-serif text-2xl text-foreground">
              {count(item)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground/35" />
          <input
            className="field h-10 w-full bg-card pl-9 text-[13px]"
            placeholder="Search matters, clients, courts"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="flex gap-1">
          {statuses.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setStatus(item)}
              aria-pressed={status === item}
              className={`tap-target inline-flex items-center gap-1.5 rounded-md px-3 text-[13px] transition-colors ${status === item ? "bg-foreground text-card" : "text-foreground/70 hover:bg-highlight hover:text-foreground"}`}
            >
              {item}
              <span className={`tabular-nums ${status === item ? "opacity-70" : "text-foreground/50"}`}>{filterCount(item)}</span>
            </button>
          ))}
        </div>
      </div>

      {loadError ? (
        <p role="alert" className="surface mt-8 p-6 text-[14px] text-red-300">
          {loadError}
        </p>
      ) : loading ? (
        <p role="status" className="mt-8 text-[14px] text-foreground/55">
          Loading your matters…
        </p>
      ) : visibleMatters.length === 0 ? (
        <div className="surface mt-8 flex min-h-72 flex-col items-center justify-center px-6 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand/10 text-brand">
            <BriefcaseBusiness className="size-6" />
          </span>
          <h2 className="mt-5 font-serif text-2xl tracking-[-0.03em]">
            {matters.length
              ? "No matching matters"
              : "Start with your first matter"}
          </h2>
          <p className="mt-2 max-w-md text-[14px] leading-relaxed text-foreground/55">
            {matters.length
              ? "Try another search or status filter."
              : "Create a matter to give your legal research, documents, and conversations a home."}
          </p>
          {!matters.length && (
            <Link
              href="/matters/new"
              className="btn-secondary mt-5 h-9 px-4 text-[13px]"
            >
              Create matter
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-3 lg:grid-cols-2">
          {visibleMatters.map((matter) => (
            <Link
              key={matter.id}
              href={`/matters/${encodeURIComponent(matter.id)}`}
              className="surface block p-5 transition-colors hover:border-brand/40"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate font-serif text-xl text-foreground">
                    {matter.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-[13px] text-foreground/55">
                    <Users className="size-3.5" />
                    {matter.client || "No client recorded"}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] ${matter.status === "Active" ? "bg-emerald-500/10 text-emerald-300" : matter.status === "Closed" || matter.status === "Archived" ? "bg-highlight text-foreground/65" : "bg-amber-500/10 text-amber-300"}`}
                >
                  {matter.status}
                </span>
              </div>
              <p className="mt-4 text-[14px] text-foreground/70">
                {matter.court || "Court not recorded"}
              </p>
              <div className="mt-5 flex flex-wrap gap-3 border-t border-border pt-4 text-[13px] text-foreground/70">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-3.5" />
                  {matter.nextDate
                    ? `Next date ${formatDate(matter.nextDate)}`
                    : "No next date recorded"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageSquare className="size-3.5" />
                  {
                    conversations.filter(
                      (conversation) => conversation.matterId === matter.id,
                    ).length
                  }{" "}
                  chats
                </span>
                <span className="inline-flex items-center gap-1.5 text-brand">
                  <MessageSquare className="size-3.5" />
                  Open workspace
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

    </section>
  );
}
