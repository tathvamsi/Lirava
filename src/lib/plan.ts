/**
 * A plan or strategy is written as markdown: a "# " title, "## " sections, "- [ ]" to-dos (things a person does), and a
 * "Task prompts" section of plain bullets (things Lirava can do). This reads it into those parts. The plan panel shows the
 * sections; the to-dos and prompt suggestions are shown in the chat, outside the plan.
 */

export const TASK = /^(\s*[-*]\s+)\[( |x|X)\]\s+(.*)$/;
const PROMPT_HEADING = /^task prompts?\b/i;
const PROMPT_LINE = /^\s*(?:[-*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/;
/** Sections that hold actions rather than the plan itself: shown in the chat, not in the plan panel. */
const ACTION_HEADING = /^(?:to-?dos?|task prompts?|next actions?)\b/i;

export type PlanChunk = { kind: "text"; text: string } | { kind: "task"; line: number; done: boolean; label: string };
export type PlanSection = { heading: string; chunks: PlanChunk[]; prompts?: string[] };
export type PlanTodo = { line: number; done: boolean; label: string };

export function parsePlan(content: string): { title: string; sections: PlanSection[]; todos: PlanTodo[]; prompts: string[] } {
  const lines = content.split("\n");
  let title = "";
  const sections: PlanSection[] = [];
  let current: PlanSection = { heading: "", chunks: [] };
  let text: string[] = [];
  const flush = () => {
    if (text.join("").trim()) current.chunks.push({ kind: "text", text: text.join("\n").trim() });
    text = [];
  };
  lines.forEach((line, i) => {
    const h1 = /^#\s+(.*)$/.exec(line);
    const h2 = /^##\s+(.*)$/.exec(line);
    const task = TASK.exec(line);
    const prompt = current.prompts && !h1 && !h2 ? PROMPT_LINE.exec(line) : null;
    if (h1 && !title) {
      title = h1[1].trim();
    } else if (h2) {
      flush();
      if (current.heading || current.chunks.length) sections.push(current);
      const heading = h2[1].trim();
      current = { heading, chunks: [], ...(PROMPT_HEADING.test(heading) ? { prompts: [] } : {}) };
    } else if (prompt) {
      // A prompt is something to run, so it is never a to-do.
      current.prompts?.push(prompt[1].trim());
    } else if (task) {
      flush();
      current.chunks.push({ kind: "task", line: i, done: task[2].toLowerCase() === "x", label: task[3].trim() });
    } else {
      text.push(line);
    }
  });
  flush();
  if (current.heading || current.chunks.length) sections.push(current);

  const todos: PlanTodo[] = [];
  const prompts: string[] = [];
  for (const s of sections) {
    prompts.push(...(s.prompts ?? []));
    for (const c of s.chunks) if (c.kind === "task") todos.push({ line: c.line, done: c.done, label: c.label });
  }
  return { title, sections, todos, prompts };
}

/** The sections that belong to the plan itself (the to-do and prompt sections are left out). */
export const planBody = (sections: PlanSection[]) => sections.filter((s) => !ACTION_HEADING.test(s.heading));

/** The markdown with one to-do ticked or unticked. Unchanged when the line is not a to-do. */
export function toggleTodo(content: string, line: number): string {
  const lines = content.split("\n");
  const m = TASK.exec(lines[line] ?? "");
  if (!m) return content;
  lines[line] = `${m[1]}[${m[2] === " " ? "x" : " "}] ${m[3]}`;
  return lines.join("\n");
}
