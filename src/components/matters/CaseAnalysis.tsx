"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, FileSearch, Gavel, Loader2, RefreshCw, Scale, ShieldCheck, Users } from "lucide-react";
import { analyseCaseDocuments, getCaseAnalysis, importCaseNodesFromPapers, setOurSide } from "@/app/actions";
import type { CaseAnalysis as Analysis, OurSide, PersonEntry } from "@/lib/types";

const AGENT_NOTE: Record<string, string> = {
  Pramaan: "Evidence",
  Nyaya: "Research",
  Vakil: "Drafting",
  Docket: "Dates and deadlines",
  "Lirava Master": "General",
};

function People({ title, people, tone }: { title: string; people: PersonEntry[]; tone?: "accused" }) {
  if (!people.length) return null;
  return (
    <div>
      <p className="mb-1 text-[11.5px] font-medium uppercase tracking-wide text-muted">{title}</p>
      <ul className="space-y-1">
        {people.map((p) => (
          <li key={p.name} className="rounded-lg border border-border px-3 py-2">
            <span className={`text-[14px] ${tone === "accused" ? "font-semibold" : "font-medium"} text-foreground`}>{p.name}</span>
            <span className="block text-[12px] text-muted">
              {p.roles.slice(0, 2).join(" · ")}
              {p.sources[0] ? ` · ${p.sources[0].name}, p. ${p.sources[0].page}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What counsel made of the papers, and the question that decides how every agent works: are we for the accused or for the
 * victim? The papers are read automatically the first time (and again on request). Each document is handed to the specialist
 * whose work it is, the people in them are sorted into accused, victim, complainant and witnesses, and the lawyer is asked
 * which side we are on. The answer is kept with the matter and given to every agent in every chat of it.
 */
export default function CaseAnalysis({ matterId, readableDocuments, preparing = false, onChange }: { matterId: string; readableDocuments: number; preparing?: boolean; onChange?: () => void }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [party, setParty] = useState("");
  const [later, setLater] = useState(false);
  const started = useRef(false);
  // Held in a ref so a new callback from the page each render does not restart the analysis.
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });

  // The papers are read on the server. This only asks it to start (if it has not) and then watches until it is done.
  const watch = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      let next = await getCaseAnalysis(matterId);
      setAnalysis(next);
      for (let i = 0; i < 600 && next.caseFile?.status === "building"; i++) {
        // Look often at first, then less often; do nothing while the tab is in the background.
        await new Promise((r) => setTimeout(r, Math.min(8000, 2500 + i * 500)));
        if (document.visibilityState !== "visible") continue;
        next = await getCaseAnalysis(matterId);
        setAnalysis(next);
      }
      if (next.caseFile?.status === "ready") changed.current?.();
      if (next.caseFile?.status === "failed") setError(next.caseFile.error ?? "The papers could not be read. Try again.");
    } catch {
      setError("The papers could not be read. Try again.");
    } finally {
      setBusy(false);
    }
  }, [matterId]);

  const run = useCallback(
    async (restart: boolean, retryFailed = false) => {
      setError(null);
      try {
        setAnalysis(await analyseCaseDocuments(matterId, restart, retryFailed));
      } catch {
        setError("The papers could not be read. Try again.");
        return;
      }
      await watch();
    },
    [matterId, watch],
  );

  useEffect(() => {
    if (!readableDocuments) return;
    let active = true;
    getCaseAnalysis(matterId)
      .then((a) => {
        if (!active || started.current) return;
        started.current = true;
        setAnalysis(a);
        // Already being read on the server: just watch. Never read: ask the server to start. Otherwise there is nothing to do.
        if (!a.caseFile) void run(false);
        else if (a.caseFile.status === "building") void watch();
        // Read earlier: make sure what the papers say is in the case tree (already-added items are skipped).
        else if (a.caseFile.status === "ready") void importCaseNodesFromPapers(matterId).then(() => changed.current?.()).catch(() => undefined);
      })
      .catch(() => active && setError("The analysis could not be loaded."));
    return () => {
      active = false;
    };
  }, [matterId, readableDocuments, run, watch]);

  const choose = async (side: OurSide, name: string) => {
    setBusy(true);
    setError(null);
    try {
      setAnalysis(await setOurSide(matterId, side, name));
      changed.current?.();
    } catch {
      setError("Your choice could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!readableDocuments) {
    return preparing ? (
      <section aria-label="Case analysis" className="mt-10 rounded-2xl border border-border p-6">
        <p role="status" className="flex items-center gap-2.5 text-[14px] text-foreground/80">
          <Loader2 className="size-4 animate-spin" /> Preparing your papers…
        </p>
      </section>
    ) : null;
  }
  const sides = analysis?.sides ?? null;
  const reading = busy && analysis?.caseFile?.status !== "ready";
  const ready = analysis?.caseFile?.status === "ready";
  const ourSide = analysis?.ourSide ?? null;
  const asking = ready && !ourSide && !later;
  const accusedNames = sides?.accused ?? [];
  const victimSide = [...(sides?.victims ?? []), ...(sides?.complainants ?? [])];

  return (
    <section aria-label="Case analysis" className="mt-10">
      <div className="flex items-center gap-3">
        <h2 className="flex-1 font-serif text-[20px] tracking-tight">What counsel found in the papers</h2>
        <button type="button" disabled={busy} onClick={() => void run(true)} className="btn-quiet inline-flex items-center gap-1.5 px-2.5 text-[12.5px]" title="Read the papers again">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          {ready ? "Read again" : "Read now"}
        </button>
      </div>

      {reading && <Working analysis={analysis} />}
      {error && <p role="alert" className="mt-4 text-[13px] text-red-300">{error}</p>}
      {ready && (analysis?.caseFile?.unread?.length ?? 0) > 0 && (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-brand/60 bg-highlight px-4 py-3 text-[13px] text-foreground">
          <p className="min-w-0 flex-1">
            Some parts could not be read, so the findings below may be missing things:{" "}
            {analysis!.caseFile!.unread!.map((u) => `${u.name} (${u.parts} part${u.parts === 1 ? "" : "s"})`).join(", ")}.
          </p>
          <button type="button" disabled={busy} onClick={() => void run(false, true)} className="btn-quiet inline-flex items-center gap-1.5 px-2.5 text-[12.5px]">
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
            Read these parts again
          </button>
        </div>
      )}

      {ready && analysis && (
        <div className="mt-5 space-y-6">
          {/* The question that sets how every agent works. Until it is answered it stands in front of the page, so it cannot be missed. */}
          {asking && <div className="fixed inset-0 z-40 bg-black/55" aria-hidden onClick={() => setLater(true)} />}
          <div
            role={asking ? "dialog" : undefined}
            aria-modal={asking ? true : undefined}
            aria-label={asking ? "Which side are we on" : undefined}
            className={`rounded-2xl border p-4 ${ourSide ? "border-border" : "border-brand/60 bg-highlight"} ${asking ? "fixed left-1/2 top-1/2 z-50 max-h-[85dvh] w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto bg-background shadow-elevated" : ""}`}
          >
            <p className="flex items-center gap-2 text-[14px] font-medium text-foreground">
              <Scale className="size-4 text-brand-readable" strokeWidth={1.75} />
              {ourSide ? "We act for" : "Which side are we on in this case?"}
            </p>
            {ourSide ? (
              <p className="mt-2 text-[14px] text-foreground">
                <span className="font-semibold">{ourSide.side === "accused" ? (analysis.civil ? "The defendant" : "The accused") : analysis.civil ? "The plaintiff / claimant" : "The victim / complainant"}</span>
                {ourSide.party ? ` — ${ourSide.party}` : ""}
                <button type="button" onClick={() => void setOurSide(matterId, null).then(setAnalysis)} className="ml-3 text-[12.5px] text-brand-readable hover:underline">
                  Change
                </button>
              </p>
            ) : (
              <>
                <p className="mt-1 text-[12.5px] text-muted">
                  Every agent works for one side. {analysis.clear ? "Pick our client from the people named in the papers." : "The papers do not make the sides clear, so say which side we are on. You can change this later."}
                </p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <SideChoice icon={<ShieldCheck className="size-4" strokeWidth={1.75} />} title={analysis.civil ? "The defendant / opposite party" : "Defence: the accused"} names={accusedNames.map((p) => p.name)} onPick={(n) => void choose("accused", n)} busy={busy} />
                  <SideChoice icon={<Gavel className="size-4" strokeWidth={1.75} />} title={analysis.civil ? "The plaintiff / claimant" : "The victim / complainant"} names={victimSide.map((p) => p.name)} onPick={(n) => void choose("victim", n)} busy={busy} />
                </div>
                {sides?.suggested && (
                  <p className="mt-3 text-[12.5px] text-foreground/80">
                    The papers name <span className="font-medium">{sides.suggested.name}</span> as our client, who is {sides.suggested.side === "accused" ? "the accused" : "on the victim side"}. Confirm below.
                  </p>
                )}
                {(sides?.conflicts.length ?? 0) > 0 && (
                  <p className="mt-3 text-[12.5px] text-foreground/80">
                    The papers call {sides?.conflicts.join(", ")} both accused and complainant (a cross-case). Choose the side we are on carefully.
                  </p>
                )}
                {!analysis.clear && (
                  <label className="mt-3 block text-[12.5px] text-muted">
                    Our client&apos;s name (optional)
                    <input value={party} onChange={(e) => setParty(e.target.value)} className="mt-1 block w-full rounded-lg border border-border bg-background px-3 py-1.5 text-[13.5px] text-foreground" />
                  </label>
                )}
                {asking && (
                  <button type="button" onClick={() => setLater(true)} className="mt-4 text-[12.5px] text-muted hover:underline">
                    Decide later (agents will work without a side until you do)
                  </button>
                )}
                {!analysis.clear && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" disabled={busy} onClick={() => void choose("accused", party)} className="btn-quiet px-3 text-[13px]">We act for the accused</button>
                    <button type="button" disabled={busy} onClick={() => void choose("victim", party)} className="btn-quiet px-3 text-[13px]">We act for the victim / complainant</button>
                  </div>
                )}
              </>
            )}
          </div>

          <Highlights analysis={analysis} />

          {sides && (
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-foreground"><Users className="size-4 text-muted" strokeWidth={1.75} /> Who is who, from the papers</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <People title="Accused" people={sides.accused} tone="accused" />
                <People title="Victim" people={sides.victims} />
                <People title="Complainant / informant" people={sides.complainants} />
                <People title="Witnesses" people={sides.witnesses} />
              </div>
              {!sides.accused.length && !sides.victims.length && !sides.complainants.length && (
                <p className="text-[13px] text-muted">The papers do not name anyone as accused, victim or complainant yet.</p>
              )}
              <p className="mt-2 text-[12px] text-muted">Read from what the documents say. Check each name against the original before relying on it.</p>
            </div>
          )}

          {analysis.routing.length > 0 && (
            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">Who took which paper</p>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {analysis.routing.map((r) => (
                  <li key={r.documentId} className="flex items-start gap-3 px-3 py-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] text-foreground">{r.name}</span>
                      <span className="block text-[12px] text-muted">{r.task}</span>
                    </span>
                    <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[11.5px] text-foreground/80" title={AGENT_NOTE[r.agentName]}>{r.agentName}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function SideChoice({ icon, title, names, onPick, busy }: { icon: React.ReactNode; title: string; names: string[]; onPick: (name: string) => void; busy: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">{icon}{title}</p>
      {names.length === 0 ? (
        <p className="mt-1 text-[12px] text-muted">No one named in the papers.</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {names.map((n) => (
            <button key={n} type="button" disabled={busy} onClick={() => onPick(n)} className="rounded-full border border-border px-2.5 py-1 text-[12.5px] text-foreground hover:border-brand/60 hover:bg-highlight">
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const when = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

/** Shown while the papers are being read: the real progress, and the papers going to the specialists one after another. */
function Working({ analysis }: { analysis: Analysis | null }) {
  const routing = analysis?.routing ?? [];
  const progress = analysis?.caseFile?.progress;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (routing.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), 3500);
    return () => clearInterval(t);
  }, [routing.length]);
  const item = routing.length ? routing[i % routing.length] : null;
  const percent = progress?.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 4;
  return (
    <div role="status" aria-live="polite" className="mt-5 overflow-hidden rounded-2xl border border-border bg-card p-5">
      <p className="flex items-center gap-2.5 text-[14px] font-medium text-foreground">
        <Loader2 className="size-4 animate-spin text-brand-readable" />
        Counsel is reading your papers. You can leave this page; the work carries on.
      </p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-highlight" aria-hidden>
        <div className="h-full rounded-full bg-brand transition-all duration-700" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1.5 text-[12px] text-muted">{progress?.total ? `${progress.done} of ${progress.total} parts read` : "Sorting the papers"}</p>
      {item && (
        <div key={item.documentId} className="mt-4 flex items-start gap-3 rounded-xl border border-border bg-background px-4 py-3 animate-message-rise">
          <FileSearch className="mt-0.5 size-4 shrink-0 text-brand-readable" strokeWidth={1.75} />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] text-foreground">{item.name}</p>
            <p className="text-[12.5px] text-muted">
              <span className="font-medium text-foreground/80">{item.agentName}</span> takes this one: {item.task.charAt(0).toLowerCase()}
              {item.task.slice(1)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The key details read from the papers: how much was found, the dates, the facts and what each side alleges. Every line names its page. */
function Highlights({ analysis }: { analysis: Analysis }) {
  const h = analysis.highlights;
  if (!h) return null;
  const cite = (s: { name: string; page: number }) => `${s.name}, p. ${s.page}`;
  const next = analysis.nextHearing;
  return (
    <div className="space-y-6">
      {next && (
        <div className="flex items-start gap-3 rounded-xl border border-brand/50 bg-highlight px-4 py-3">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-brand-readable" strokeWidth={1.75} />
          <div className="min-w-0">
            <p className="text-[12px] font-medium uppercase tracking-wide text-muted">Next hearing</p>
            <p className="text-[15px] font-semibold text-foreground">{when(next.date)}</p>
            <p className="text-[13px] leading-snug text-foreground/85">{next.what}</p>
            <p className="text-[11.5px] text-muted">{cite(next.source)}</p>
          </div>
        </div>
      )}
      <p className="text-[13px] text-muted">
        Read {h.counts.documents} {h.counts.documents === 1 ? "paper" : "papers"}: {h.counts.parties} people, {h.counts.events} dated events, {h.counts.facts} facts.
      </p>
      {h.chronology.length > 0 && (
        <div>
          <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-foreground"><CalendarClock className="size-4 text-muted" strokeWidth={1.75} /> Key dates</p>
          <ol className="space-y-2 border-l border-border pl-4">
            {h.chronology.map((e, idx) => (
              <li key={idx} className="relative">
                <span className="absolute -left-[21px] top-[7px] size-2 rounded-full border-2 border-brand bg-background" aria-hidden />
                <span className="text-[13px] font-semibold text-foreground">{when(e.date)}</span>
                <span className="block text-[14px] leading-snug text-foreground/90">{e.what}</span>
                <span className="block text-[11.5px] text-muted">{cite(e.source)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {h.facts.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-foreground">Key facts</p>
          <ul className="space-y-1.5">
            {h.facts.map((f, idx) => (
              <li key={idx} className="text-[14px] leading-snug text-foreground/90">
                {f.text} <span className="text-[11.5px] text-muted">({cite(f.source)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {h.claims.length > 0 && (
        <div>
          <p className="mb-2 text-[13px] font-medium text-foreground">What the papers allege or ask for</p>
          <ul className="space-y-1.5">
            {h.claims.map((f, idx) => (
              <li key={idx} className="text-[14px] leading-snug text-foreground/90">
                {f.text} <span className="text-[11.5px] text-muted">({cite(f.source)})</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
