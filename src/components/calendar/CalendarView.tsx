"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FolderKanban,
  Plus,
  X,
} from "lucide-react";
import { updateMatterNextDate } from "@/app/actions";
import { getClientMatters, invalidateClientMatters, subscribeClientMatters } from "@/lib/client-cache";
import type { Matter } from "@/lib/types";

type CalendarEvent = {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  kind: "hearing" | "deadline" | "key_date";
  matter: Matter;
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function formatReadableDate(key: string): string {
  const date = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return key;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatMonthTitle(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, monthIndex, 15, 12, 0, 0)));
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarView() {
  const [matters, setMatters] = useState<Matter[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const today = todayKey();
  const [initialYear, initialMonth] = today.split("-").map(Number);
  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth, setViewMonth] = useState(initialMonth - 1);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [viewMode, setViewMode] = useState<"month" | "agenda">("month");
  const [agendaFilter, setAgendaFilter] = useState<"all" | "upcoming" | "overdue">("upcoming");
  const [pickMatterId, setPickMatterId] = useState<string>("");
  const [savingDate, setSavingDate] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      getClientMatters()
        .then((items) => {
          if (!active) return;
          setMatters(items);
          setLoadError(null);
        })
        .catch(() => {
          if (active) setLoadError("Could not load your matters. Please refresh.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    const unsubscribe = subscribeClientMatters(load);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const events = useMemo<CalendarEvent[]>(() => {
    const items: CalendarEvent[] = [];
    for (const matter of matters) {
      if (matter.status === "Archived" || matter.status === "Closed") continue;
      const seenDates = new Set<string>();

      if (matter.nextDate && /^\d{4}-\d{2}-\d{2}$/.test(matter.nextDate)) {
        seenDates.add(`${matter.nextDate}|hearing`);
        items.push({
          id: `${matter.id}-next`,
          date: matter.nextDate,
          label: "Next hearing / date",
          kind: "hearing",
          matter,
        });
      }

      const deadline = matter.intake?.deadline;
      if (deadline && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline !== matter.nextDate) {
        seenDates.add(`${deadline}|deadline`);
        items.push({
          id: `${matter.id}-deadline`,
          date: deadline,
          label: "Filing deadline",
          kind: "deadline",
          matter,
        });
      }

      for (const kd of matter.intake?.keyDates ?? []) {
        if (!kd.date || !/^\d{4}-\d{2}-\d{2}$/.test(kd.date)) continue;
        const key = `${kd.date}|${kd.label}`;
        if (seenDates.has(key)) continue;
        seenDates.add(key);
        items.push({
          id: `${matter.id}-${kd.date}-${kd.label}`,
          date: kd.date,
          label: kd.label || "Key date",
          kind: "key_date",
          matter,
        });
      }
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }, [matters]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ key: string; day: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ key: `empty-start-${i}`, day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ key: toDateKey(viewYear, viewMonth, d), day: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `empty-end-${cells.length}`, day: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectedDayEvents = eventsByDate.get(selectedDate) ?? [];

  const schedulableMatters = useMemo(
    () =>
      matters.filter(
        (m) => m.status !== "Archived" && m.status !== "Closed" && m.nextDate !== selectedDate,
      ),
    [matters, selectedDate],
  );

  const scheduleExistingMatter = async () => {
    if (!pickMatterId || savingDate) return;
    setSavingDate(true);
    setSaveError(null);
    try {
      const updated = await updateMatterNextDate(pickMatterId, selectedDate);
      setMatters((cur) => cur.map((m) => (m.id === updated.id ? updated : m)));
      invalidateClientMatters();
      setPickMatterId("");
    } catch {
      setSaveError("Could not schedule this matter. Please try again.");
    } finally {
      setSavingDate(false);
    }
  };

  const overdueCount = useMemo(
    () => events.filter((ev) => ev.date < today).length,
    [events, today],
  );
  const upcomingCount = useMemo(
    () => events.filter((ev) => ev.date >= today).length,
    [events, today],
  );

  const agendaEvents = useMemo(() => {
    if (agendaFilter === "overdue") return events.filter((ev) => ev.date < today);
    if (agendaFilter === "upcoming") return events.filter((ev) => ev.date >= today);
    return events;
  }, [events, agendaFilter, today]);

  const removeFromDate = async (matterId: string) => {
    if (savingDate) return;
    setSavingDate(true);
    setSaveError(null);
    try {
      const updated = await updateMatterNextDate(matterId, null);
      setMatters((cur) => cur.map((m) => (m.id === updated.id ? updated : m)));
      invalidateClientMatters();
    } catch {
      setSaveError("Could not remove this matter from the date. Please try again.");
    } finally {
      setSavingDate(false);
    }
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const t = todayKey();
    const [y, m] = t.split("-").map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    setSelectedDate(t);
  };

  const renderEventCard = (ev: CalendarEvent, showDate = false) => {
    const overdue = ev.date < today;
    const isToday = ev.date === today;
    return (
      <div
        key={ev.id}
        className="flex min-h-14 items-center gap-2 rounded-xl border border-border/70 bg-card/50 pr-2 transition-colors hover:border-brand/40 hover:bg-card"
      >
        <Link
          href={`/matters/${encodeURIComponent(ev.matter.id)}`}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 px-3.5 py-2.5"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                  overdue
                    ? "bg-destructive/15 text-destructive"
                    : isToday
                      ? "bg-brand/20 text-brand-readable"
                      : "bg-highlight text-foreground/75"
                }`}
              >
                {ev.label}
              </span>
              {showDate && (
                <span className="text-[11.5px] text-foreground/55">
                  {isToday ? "Today" : formatReadableDate(ev.date)}
                </span>
              )}
            </div>
            <div className="mt-1 truncate text-[14px] font-medium text-foreground">
              {ev.matter.title}
            </div>
            <div className="mt-0.5 truncate text-[12px] text-foreground/55">
              {[ev.matter.court, ev.matter.client].filter(Boolean).join(" · ") || ev.matter.status}
            </div>
          </div>
          <ArrowRight className="size-4 shrink-0 text-foreground/40" />
        </Link>
        {ev.kind === "hearing" && (
          <button
            type="button"
            disabled={savingDate}
            onClick={() => void removeFromDate(ev.matter.id)}
            title="Remove from this date"
            aria-label={`Remove ${ev.matter.title} from ${ev.date}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-foreground/45 transition-colors hover:bg-destructive/15 hover:text-destructive disabled:opacity-40"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    );
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-8 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl tracking-[-0.04em] text-foreground sm:text-4xl">
            Case Calendar
          </h1>
          <p className="mt-1 text-[13.5px] text-foreground/60">
            Dates recorded on your matters. Confirm court dates against the official court source.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="grid grid-cols-2 rounded-xl border border-border/80 bg-card/50 p-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`min-h-8 rounded-lg px-3 font-medium transition-colors ${
                viewMode === "month" ? "bg-highlight text-foreground" : "text-foreground/60 hover:text-foreground"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("agenda")}
              className={`min-h-8 rounded-lg px-3 font-medium transition-colors ${
                viewMode === "agenda" ? "bg-highlight text-foreground" : "text-foreground/60 hover:text-foreground"
              }`}
            >
              Agenda
            </button>
          </div>
          <Link
            href="/matters/new"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
          >
            <Plus className="size-4" />
            New matter
          </Link>
        </div>
      </div>

      {/* Quick summary pills */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border/70 bg-card/40 px-3.5 py-2.5">
          <div className="text-[11.5px] text-foreground/55">Upcoming dates</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[18px] font-semibold text-foreground">
            <CalendarDays className="size-4 text-brand-readable" />
            {upcomingCount}
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/40 px-3.5 py-2.5">
          <div className="text-[11.5px] text-foreground/55">Overdue</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[18px] font-semibold text-foreground">
            <AlertCircle className={`size-4 ${overdueCount > 0 ? "text-destructive" : "text-foreground/40"}`} />
            {overdueCount}
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-border/70 bg-card/40 px-3.5 py-2.5 sm:col-span-1">
          <div className="text-[11.5px] text-foreground/55">Active matters</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[18px] font-semibold text-foreground">
            <FolderKanban className="size-4 text-brand-readable" />
            {matters.filter((m) => m.status !== "Archived" && m.status !== "Closed").length}
          </div>
        </div>
      </div>

      {loadError && (
        <div className="mt-5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          {loadError}
        </div>
      )}

      {loading ? (
        <p className="py-12 text-center text-[13.5px] text-foreground/50">Loading calendar…</p>
      ) : viewMode === "month" ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.45fr_0.85fr]">
          {/* Month Grid */}
          <div className="rounded-2xl border border-border/80 bg-card/50 p-3 sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-foreground sm:text-[18px]">
                {formatMonthTitle(viewYear, viewMonth)}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={jumpToToday}
                  className="min-h-8 rounded-lg border border-border px-2.5 text-[12px] font-medium text-foreground/80 hover:bg-highlight hover:text-foreground"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={prevMonth}
                  aria-label="Previous month"
                  className="flex size-9 items-center justify-center rounded-lg text-foreground/70 hover:bg-highlight hover:text-foreground"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  aria-label="Next month"
                  className="flex size-9 items-center justify-center rounded-lg text-foreground/70 hover:bg-highlight hover:text-foreground"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11.5px] font-semibold uppercase tracking-wide text-foreground/55">
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1.5">
                  {day}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-1.5">
              {monthCells.map((cell) => {
                if (cell.day === null) {
                  return <div key={cell.key} className="min-h-12 rounded-xl bg-background/15 sm:min-h-22" />;
                }
                const dayEvents = eventsByDate.get(cell.key) ?? [];
                const isSelected = cell.key === selectedDate;
                const isToday = cell.key === today;
                const hasOverdue = dayEvents.some((ev) => ev.date < today);

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => setSelectedDate(cell.key)}
                    className={`flex min-h-12 flex-col items-center rounded-xl border p-1.5 text-left transition-colors sm:min-h-22 sm:items-stretch ${
                      isSelected
                        ? "border-brand bg-brand/10 ring-1 ring-brand/50 text-foreground"
                        : isToday
                          ? "border-brand/50 bg-highlight/70 text-foreground"
                          : "border-border/50 bg-background/40 text-foreground/90 hover:border-border hover:bg-highlight/50"
                    }`}
                  >
                    <div className="flex w-full items-center justify-center sm:justify-between">
                      <span
                        className={`inline-flex size-6 items-center justify-center rounded-full text-[12.5px] ${
                          isToday
                            ? "bg-brand font-semibold text-white"
                            : isSelected
                              ? "font-semibold text-brand-readable"
                              : "font-medium"
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayEvents.length > 0 && (
                        <span
                          className={`hidden rounded px-1 text-[10px] font-semibold sm:inline-block ${
                            hasOverdue
                              ? "bg-destructive/15 text-destructive"
                              : "bg-brand/15 text-brand-readable"
                          }`}
                        >
                          {dayEvents.length}
                        </span>
                      )}
                    </div>

                    {/* Mobile: clear indicator dots */}
                    {dayEvents.length > 0 && (
                      <div className="mt-1 flex items-center gap-0.5 sm:hidden">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <span
                            key={ev.id}
                            className={`size-1.5 rounded-full ${
                              ev.date < today ? "bg-destructive" : "bg-brand"
                            }`}
                          />
                        ))}
                      </div>
                    )}

                    {/* Desktop/tablet: readable matter titles inside the cell */}
                    {dayEvents.length > 0 && (
                      <div className="mt-1 hidden w-full space-y-0.5 sm:block">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className={`truncate rounded px-1 py-0.5 text-[10.5px] leading-tight font-medium ${
                              ev.date < today
                                ? "bg-destructive/15 text-destructive"
                                : "bg-brand/15 text-foreground"
                            }`}
                          >
                            {ev.matter.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="px-1 text-[10px] text-foreground/55">
                            +{dayEvents.length - 2} more
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Panel */}
          <div className="rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[11.5px] font-medium uppercase tracking-wide text-foreground/50">
                  {selectedDate === today ? "Today" : "Selected date"}
                </div>
                <h2 className="text-[15px] font-semibold text-foreground">
                  {formatReadableDate(selectedDate)}
                </h2>
              </div>
              <span className="rounded-full bg-highlight px-2.5 py-0.5 text-[12px] text-foreground/70">
                {selectedDayEvents.length} {selectedDayEvents.length === 1 ? "item" : "items"}
              </span>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-5 text-center">
                <Clock3 className="mx-auto size-5 text-foreground/35" />
                <p className="mt-2 text-[13px] text-foreground/60">
                  No hearings or deadlines on this date.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEvents.map((ev) => renderEventCard(ev, false))}
              </div>
            )}

            <div className="mt-4 border-t border-border/60 pt-4">
              <label htmlFor="schedule-matter-select" className="block text-[12px] font-medium text-foreground/70">
                Schedule an existing matter
              </label>
              {schedulableMatters.length > 0 ? (
                <div className="mt-1.5 flex items-center gap-2">
                  <select
                    id="schedule-matter-select"
                    value={pickMatterId}
                    onChange={(e) => setPickMatterId(e.target.value)}
                    disabled={savingDate}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-[13px] text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Select a matter…</option>
                    {schedulableMatters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!pickMatterId || savingDate}
                    onClick={() => void scheduleExistingMatter()}
                    className="h-10 shrink-0 rounded-xl bg-brand px-3.5 text-[13px] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {savingDate ? "Saving…" : "Add"}
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-[12px] text-foreground/50">
                  All active matters are already scheduled on this date.
                </p>
              )}
              {saveError && (
                <p role="alert" className="mt-1.5 text-[12px] text-destructive">
                  {saveError}
                </p>
              )}
              <Link
                href="/matters/new"
                className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-readable hover:underline"
              >
                <Plus className="size-3.5" /> Or create a new matter
              </Link>
            </div>
          </div>
        </div>
      ) : (
        /* Cause List / Agenda View */
        <div className="mt-6 rounded-2xl border border-border/70 bg-card/40 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-foreground">Cause list &amp; deadlines</h2>
            <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-background/60 p-1 text-[12px]">
              {(["upcoming", "overdue", "all"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setAgendaFilter(filter)}
                  className={`min-h-7 rounded-lg px-2.5 capitalize transition-colors ${
                    agendaFilter === filter ? "bg-highlight font-medium text-foreground" : "text-foreground/60 hover:text-foreground"
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {agendaEvents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center">
              <CalendarDays className="mx-auto size-6 text-foreground/35" />
              <p className="mt-2 text-[13.5px] text-foreground/60">
                No {agendaFilter === "all" ? "" : `${agendaFilter} `}dates scheduled across your active matters.
              </p>
              <Link
                href="/matters/new"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-[13px] font-medium text-white hover:opacity-90"
              >
                <Plus className="size-3.5" /> Create matter
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {agendaEvents.map((ev) => renderEventCard(ev, true))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
