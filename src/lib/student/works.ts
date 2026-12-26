import { z } from "zod";
import { isFilled } from "@/lib/memo/content";

/**
 * What the student writes outside the six chapters of the memo. One row each in
 * `student_works`, saved as `{ v: 1, content }`.
 */

const text = z.string().max(6000).default("");
const line = z.string().max(1000);
const lines = z.array(line).max(40).default([]);
const label = z.string().max(300);

export const CHAPTER_STATES = ["todo", "writing", "review", "done"] as const;
export const REFERENCE_KINDS = ["book", "article", "thesis", "law", "web"] as const;
export const INNOVATION_KINDS = ["product", "service", "process", "model", "technology"] as const;
export const PROTOTYPE_STATES = ["idea", "drawing", "mockup", "working", "tested"] as const;

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .or(z.literal(""))
  .default("");

export const workSchemas = {
  research: z.object({
    question: text,
    subQuestions: lines,
    hypotheses: lines,
    goals: lines,
    method: text,
    field: text,
    chapters: z
      .array(z.object({ title: label, due: day, state: z.enum(CHAPTER_STATES).default("todo") }))
      .max(30)
      .default([]),
  }),
  references: z.object({
    items: z
      .array(
        z.object({
          kind: z.enum(REFERENCE_KINDS).default("book"),
          authors: label.default(""),
          year: z.string().max(20).default(""),
          title: z.string().max(500).default(""),
          source: z.string().max(500).default(""),
          pages: z.string().max(60).default(""),
          url: z.string().max(1000).default(""),
          note: z.string().max(2000).default(""),
        }),
      )
      .max(300)
      .default([]),
  }),
  innovation: z.object({
    problem: text,
    solution: text,
    kinds: z.array(z.enum(INNOVATION_KINDS)).max(5).default([]),
    difference: text,
    values: lines,
    growth: text,
    team: z
      .array(z.object({ name: label, skill: label, role: label }))
      .max(12)
      .default([]),
  }),
  prototype: z.object({
    state: z.enum(PROTOTYPE_STATES).or(z.literal("")).default(""),
    description: text,
    link: z.string().max(1000).default(""),
    tests: z
      .array(z.object({ what: label, who: label, result: z.string().max(1000).default("") }))
      .max(40)
      .default([]),
    next: lines,
  }),
  patent: z.object({
    title: z.string().max(300).default(""),
    field: text,
    searches: z
      .array(
        z.object({ base: label, words: label, found: label, difference: z.string().max(1000) }),
      )
      .max(60)
      .default([]),
    prior: text,
    solution: text,
    claims: lines,
    abstract: text,
    drawings: lines,
  }),
  defense: z.object({
    minutes: z.number().int().min(5).max(60).default(15),
    slides: z
      .array(
        z.object({
          key: z.string().max(40),
          title: z.string().max(200),
          points: z.array(z.string().max(600)).max(12).default([]),
          note: z.string().max(3000).default(""),
          /** Changed by hand: "update from my file" leaves it alone. */
          edited: z.boolean().default(false),
        }),
      )
      .max(40)
      .default([]),
    answers: z.record(z.string().max(40), z.string().max(3000)).default({}),
  }),
} as const;

export type StudentWorks = { [K in keyof typeof workSchemas]: z.infer<(typeof workSchemas)[K]> };
export type StudentTool = keyof StudentWorks;
export const STUDENT_TOOLS = Object.keys(workSchemas) as StudentTool[];

export function emptyWork<K extends StudentTool>(tool: K): StudentWorks[K] {
  return workSchemas[tool].parse({}) as StudentWorks[K];
}

/** Reads a saved work. Never throws: what cannot be read comes back empty. */
export function readWork<K extends StudentTool>(tool: K, saved: unknown): StudentWorks[K] {
  const content = (saved as { content?: unknown } | null)?.content ?? {};
  const parsed = workSchemas[tool].safeParse(content);
  return parsed.success ? (parsed.data as StudentWorks[K]) : emptyWork(tool);
}

/** The boxes that count for the progress of each tool. */
const BOXES: Record<StudentTool, string[]> = {
  research: ["question", "subQuestions", "goals", "method", "field", "chapters"],
  references: ["items"],
  innovation: ["problem", "solution", "kinds", "difference", "values", "growth", "team"],
  prototype: ["state", "description", "tests", "next"],
  patent: ["title", "field", "searches", "prior", "solution", "claims", "abstract"],
  defense: ["slides"],
};

/** References are never "complete": ten are a start a supervisor accepts to look at. */
const ENOUGH_REFERENCES = 10;

export function workProgress<K extends StudentTool>(tool: K, content: StudentWorks[K]) {
  if (tool === "references") {
    const items = (content as StudentWorks["references"]).items.filter((r) => r.title.trim());
    return { done: Math.min(items.length, ENOUGH_REFERENCES), total: ENOUGH_REFERENCES };
  }
  const values = content as Record<string, unknown>;
  const keys = BOXES[tool];
  // A chapter always has a state: only its title says that it was written.
  const filled = (k: string) =>
    k === "chapters"
      ? (values[k] as StudentWorks["research"]["chapters"]).some((c) => c.title.trim())
      : isFilled(values[k]);
  return { done: keys.filter(filled).length, total: keys.length };
}

/** A suggestion only goes into empty boxes: it never replaces what the student wrote. */
export function fillWork<T extends object>(current: T, suggested: Partial<T>): T {
  const out = { ...current } as Record<string, unknown>;
  for (const [key, value] of Object.entries(suggested)) {
    if (key in out && !isFilled(out[key])) out[key] = value;
  }
  return out as T;
}

type Reference = StudentWorks["references"]["items"][number];

/**
 * One line of the reference list: author (year). title. source, pages. link.
 * Parts that are missing are left out, with their punctuation.
 */
export function referenceLine(r: Reference): string {
  const t = (s: string) => s.trim().replace(/[.,،\s]+$/, "");
  const who = [t(r.authors), r.year.trim() && `(${r.year.trim()})`].filter(Boolean).join(" ");
  const where = [t(r.source), t(r.pages)].filter(Boolean).join("، ");
  return [who, t(r.title), where]
    .filter(Boolean)
    .map((s) => `${s}.`)
    .concat(r.url.trim() ? [r.url.trim()] : [])
    .join(" ");
}

/** The list as it goes in the memo: laws apart, then by author. */
export function sortedReferences(items: Reference[]): Reference[] {
  const order = (r: Reference) => (r.kind === "law" ? 1 : r.kind === "web" ? 2 : 0);
  return items
    .filter((r) => r.title.trim())
    .sort(
      (a, b) =>
        order(a) - order(b) || (a.authors || a.title).localeCompare(b.authors || b.title, "ar"),
    );
}

/** INAPI takes an abstract of 15 lines at most; a line of a typed page holds about 90 signs. */
export const ABSTRACT_MAX_LINES = 15;
export function abstractLines(textValue: string): number {
  return textValue
    .trim()
    .split(/\n/)
    .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 90)), textValue.trim() ? 0 : -1);
}
