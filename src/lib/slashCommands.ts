/**
 * Slash commands for the message box. Typing "/" as the first character opens a list of them; choosing one fills the box with a
 * ready prompt that the lawyer can edit before sending. This file holds the list and the matching rules, with no React in it,
 * so the rules can be tested on their own.
 */

export type SlashCommand = {
  /** What is typed after the slash: "hearing-prep" for /hearing-prep. Lower case, letters and hyphens. */
  name: string;
  /** One line shown in the list. */
  description: string;
  /** The text put in the message box. When it ends with ": " the lawyer types the rest (a witness, a list of sections). */
  prompt: string;
  /** True when the prompt only makes sense inside a matter ("this matter"). Outside one the command is listed but cannot be chosen. */
  needsMatter: boolean;
  /** Extra words that also find the command ("brief" finds /hearing-prep). */
  keywords: string[];
  /** The icon shown beside it (a name from lucide-react, resolved in the menu). */
  icon: "Gavel" | "CalendarClock" | "ListOrdered" | "FilePenLine" | "MessageSquareQuote" | "ArrowLeftRight" | "BadgeCheck" | "FileText";
};

export const SLASH_COMMANDS: readonly SlashCommand[] = [
  {
    name: "hearing-prep",
    description: "Brief for the next hearing: issues, arguments, documents, questions from the bench",
    prompt:
      "Prepare me for the next hearing in this matter. Give me: (1) where the case stands and the next date, (2) the issues the court will decide, (3) our strongest arguments, each with the sections and judgments that support it, (4) the other side's likely arguments and our answers, (5) the documents to carry and the exhibits to refer to, (6) the questions the bench is likely to ask, with short answers. Use only the papers on this matter and say plainly where something is missing.",
    needsMatter: true,
    keywords: ["brief", "next hearing", "prepare", "court"],
    icon: "Gavel",
  },
  {
    name: "limitation",
    description: "Limitation period and the last date to file",
    prompt:
      "Work out the limitation for this matter. State the trigger date, the period and the Act and section it comes from, the last date to file, and whether an extension or condonation of delay is available. If a date is missing from the papers, tell me what I need to give you.",
    needsMatter: true,
    keywords: ["deadline", "time limit", "last date", "delay", "condonation"],
    icon: "CalendarClock",
  },
  {
    name: "chronology",
    description: "Dated timeline of the facts, with the source of each",
    prompt:
      "Build a dated chronology of this matter. For each event give the date, what happened and the document it comes from. Mark gaps in the dates and any contradictions between documents.",
    needsMatter: true,
    keywords: ["timeline", "dates", "events", "facts"],
    icon: "ListOrdered",
  },
  {
    name: "draft",
    description: "Start a draft: notice, reply, application, petition",
    prompt:
      "I need a draft for this matter. Ask me which document I need (legal notice, reply, bail application, petition, written statement) and the relief we want, then draft it from the facts on the papers. Mark anything you had to assume.",
    needsMatter: true,
    keywords: ["notice", "reply", "application", "petition", "bail application", "write"],
    icon: "FilePenLine",
  },
  {
    name: "cross-exam",
    description: "Cross-examination plan for a witness",
    prompt:
      "Using the papers on this matter, prepare a cross-examination plan for the witness I name below. List the points to establish, the contradictions with earlier statements and documents, and the questions in order. Witness: ",
    needsMatter: true,
    keywords: ["witness", "cross examination", "questions", "deposition"],
    icon: "MessageSquareQuote",
  },
  {
    name: "old-to-new",
    description: "Convert IPC, CrPC or Evidence Act sections to BNS, BNSS or BSA",
    prompt:
      "Convert these sections from the old criminal laws to the new ones (IPC to BNS, CrPC to BNSS, Evidence Act to BSA). For each, give the new section, say whether it was changed, and note any new or dropped provision. Sections: ",
    needsMatter: false,
    keywords: ["ipc", "bns", "crpc", "bnss", "evidence act", "bsa", "section", "convert", "mapping"],
    icon: "ArrowLeftRight",
  },
  {
    name: "cite",
    description: "Check the citations in the last answer",
    prompt:
      "Check the citations in your last answer. For each statute and case, say whether it is in the library, quote the line that supports it, and flag any you cannot confirm.",
    needsMatter: false,
    keywords: ["citations", "verify", "check", "authority", "sources"],
    icon: "BadgeCheck",
  },
  {
    name: "summarise",
    description: "One-page summary of the matter or an attached document",
    prompt:
      "Summarise this matter, or the document I attached, on one page: the parties, the claim or charge, the key facts and dates, the stage, and what we should do next.",
    needsMatter: false,
    keywords: ["summary", "summarize", "overview", "digest"],
    icon: "FileText",
  },
];

/** The command being typed, if the text is just "/" and some letters (no space yet); otherwise null. Returns the letters after the slash. */
export function slashQuery(text: string): string | null {
  const m = /^\/([a-z-]*)$/i.exec(text);
  return m ? m[1].toLowerCase() : null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** The commands that fit what has been typed after the slash. Names that start with it come first, then names that contain it, then descriptions and keywords. */
export function filterSlashCommands(query: string, list: readonly SlashCommand[] = SLASH_COMMANDS): SlashCommand[] {
  const q = norm(query);
  if (!q) return [...list];
  const rank = (c: SlashCommand): number => {
    const name = norm(c.name);
    if (name.startsWith(q)) return 0;
    if (name.includes(q)) return 1;
    if (c.keywords.some((k) => norm(k).startsWith(q))) return 2;
    if (c.keywords.some((k) => norm(k).includes(q)) || norm(c.description).includes(q)) return 3;
    return -1;
  };
  return list
    .map((c, i) => ({ c, i, r: rank(c) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.c);
}

/** The command named by the first word of the text ("/cross-exam Mr. Rao" gives cross-exam), if it is one of ours. */
export function slashCommandFor(text: string, list: readonly SlashCommand[] = SLASH_COMMANDS): SlashCommand | null {
  const m = /^\/([a-z-]+)(?:\s|$)/i.exec(text.trim());
  return (m && list.find((c) => c.name === m[1].toLowerCase())) || null;
}

/**
 * When the text starts with a complete command followed by words ("/cross-exam Mr. Rao"), the prompt with those words added, so a
 * lawyer who types the whole command and sends it gets the same result as one who picked it from the list. Otherwise null.
 */
export function expandSlashCommand(text: string, list: readonly SlashCommand[] = SLASH_COMMANDS): string | null {
  const m = /^\/([a-z-]+)(?:\s+([\s\S]+))?$/i.exec(text.trim());
  if (!m) return null;
  const cmd = list.find((c) => c.name === m[1].toLowerCase());
  const extra = m[2]?.trim();
  if (!cmd || !extra) return null;
  return cmd.prompt.endsWith(": ") ? `${cmd.prompt}${extra}` : `${cmd.prompt}\n\nAlso: ${extra}`;
}
