import { z } from "zod";
import { bmcBlockIds } from "@/lib/bmc";
import type { FinancialPlanInput } from "@/lib/financial-plan";

/**
 * What each part of the project memo holds, and how it is read back.
 *
 * Saved in `cde_works.report` (and `startup_works.report` for the canvas of a
 * startup) as `{ v: 2, content }`. Drafts saved before were free text: they are
 * read into the new parts, and whatever has no place there is kept in `extra`.
 */

const text = z.string().max(6000).default("");
const line = z.string().max(1000);
const lines = z.array(line).max(30).default([]);
const label = z.string().max(200);
const money = z.number().min(0).max(1e13);
const count = z.number().min(0).max(1e9);
const extra = z
  .array(z.object({ title: label, text: z.string().max(12000) }))
  .max(20)
  .default([]);

export const memoSchemas = {
  market: z.object({
    size: text,
    demand: text,
    target: text,
    channels: text,
    competitors: z
      .array(z.object({ name: label, strengths: line, weaknesses: line }))
      .max(30)
      .default([]),
    extra,
  }),
  swot: z.object({
    strengths: lines,
    weaknesses: lines,
    opportunities: lines,
    threats: lines,
    extra,
  }),
  bmc: z.object({
    ...(Object.fromEntries(bmcBlockIds.map((id) => [id, lines])) as Record<
      (typeof bmcBlockIds)[number],
      typeof lines
    >),
    extra,
  }),
  technical: z.object({
    people: z
      .array(z.object({ role: label, count }))
      .max(40)
      .default([]),
    equipment: z
      .array(z.object({ name: label, qty: count, price: money }))
      .max(80)
      .default([]),
    process: lines,
    schedule: z
      .array(
        z.object({
          task: label,
          start: z.number().int().min(1).max(60),
          months: z.number().int().min(1).max(60),
        }),
      )
      .max(40)
      .default([]),
    location: text,
    extra,
  }),
  costs: z.object({
    investments: z
      .array(z.object({ label, amount: money }))
      .max(80)
      .default([]),
    monthly: z
      .array(z.object({ label, amount: money }))
      .max(80)
      .default([]),
    revenue: z
      .array(z.object({ label, qty: count, price: money }))
      .max(80)
      .default([]),
    extra,
  }),
} as const;

export type MemoContent = { [K in keyof typeof memoSchemas]: z.infer<(typeof memoSchemas)[K]> };
/** The parts saved here; the sixth, the financial plan, has its own table. */
export type MemoPart = keyof MemoContent;
export type MemoChapter = MemoPart | "financial";

export const MEMO_PARTS = Object.keys(memoSchemas) as MemoPart[];
/** The order of the chapters in the memo. */
export const MEMO_CHAPTERS: MemoChapter[] = [...MEMO_PARTS, "financial"];

export function emptyContent<K extends MemoPart>(part: K): MemoContent[K] {
  return memoSchemas[part].parse({}) as MemoContent[K];
}

type LegacyReport = {
  v?: number;
  content?: unknown;
  blocks?: Record<string, unknown>;
  sections?: { title?: unknown; content?: unknown }[];
  checklist?: unknown[];
};

/** One idea per line, without the bullets and numbers the assistant used to write. */
export function splitIdeas(value: string): string[] {
  return value
    .split(/\n+/)
    .map((s) =>
      s
        .replace(/^\s*(?:[-–•*]+|\d+[.)-])\s*/, "")
        .replace(/\*\*/g, "")
        .trim(),
    )
    .filter(Boolean)
    .map((s) => s.slice(0, 1000))
    .slice(0, 30);
}

/** Reads a saved part, new or old. Never throws: a part that cannot be read comes back empty. */
export function readContent<K extends MemoPart>(
  part: K,
  report: unknown,
  /** What the member had typed in the old form, so it is not shown twice. */
  typed: string[] = [],
): MemoContent[K] {
  const empty = emptyContent(part);
  const r = (report ?? {}) as LegacyReport;
  if (r.v === 2) {
    const parsed = memoSchemas[part].safeParse(r.content);
    return parsed.success ? (parsed.data as MemoContent[K]) : empty;
  }
  const out = empty as MemoContent[K] & { extra: { title: string; text: string }[] };
  if (part === "bmc" && r.blocks) {
    for (const id of bmcBlockIds) {
      const value = r.blocks[id];
      if (typeof value === "string") (out as MemoContent["bmc"])[id] = splitIdeas(value);
    }
  }
  const repeated = new Set(["", "—", ...typed.map((s) => s.trim())]);
  for (const s of Array.isArray(r.sections) ? r.sections : []) {
    const body = String(s.content ?? "").trim();
    // The old form saved what was typed as if it were a draft when the assistant failed.
    if (repeated.has(body) || out.extra.length >= 19) continue;
    out.extra.push({ title: String(s.title ?? "").slice(0, 200), text: body.slice(0, 12000) });
  }
  const checks = (r.checklist ?? []).filter((c): c is string => typeof c === "string");
  if (checks.length) {
    out.extra.push({ title: "قائمة التحقق", text: checks.map((c) => `- ${c}`).join("\n") });
  }
  return out;
}

const hasText = (v: string) => v.trim().length > 0;

export function isFilled(value: unknown): boolean {
  if (typeof value === "string") return hasText(value);
  if (!Array.isArray(value)) return false;
  // A row just added and still blank does not count.
  return value.some((row) =>
    typeof row === "string"
      ? hasText(row)
      : Object.values(row as Record<string, unknown>).some(
          (v) => typeof v === "string" && hasText(v),
        ),
  );
}

const keysOf = (part: MemoPart) =>
  Object.keys(memoSchemas[part].shape).filter((k) => k !== "extra");

/** How many of the boxes of a part hold something. */
export function progressOf<K extends MemoPart>(part: K, content: MemoContent[K]) {
  const keys = keysOf(part);
  const values = content as Record<string, unknown>;
  return { done: keys.filter((k) => isFilled(values[k])).length, total: keys.length };
}

export const filledKeys = <K extends MemoPart>(part: K, content: MemoContent[K]) =>
  keysOf(part).map((k) => ({ key: k, filled: isFilled((content as Record<string, unknown>)[k]) }));

/** A suggestion only goes into empty boxes: it never replaces what the member wrote. */
export function fillEmpty<K extends MemoPart>(
  part: K,
  current: MemoContent[K],
  suggested: MemoContent[K],
): MemoContent[K] {
  const out = { ...current } as Record<string, unknown>;
  const from = suggested as Record<string, unknown>;
  for (const key of keysOf(part)) if (!isFilled(out[key])) out[key] = from[key];
  return out as MemoContent[K];
}

export function costTotals(c: MemoContent["costs"]) {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const investment = sum(c.investments.map((r) => r.amount));
  const costs = sum(c.monthly.map((r) => r.amount));
  const revenue = sum(c.revenue.map((r) => r.qty * r.price));
  const result = revenue - costs;
  return {
    investment,
    costs,
    revenue,
    result,
    /** Months of result needed to recover the investment; null when it never does. */
    payback: investment > 0 && result > 0 ? Math.ceil(investment / result) : null,
  };
}

/** The boxes of the financial plan that count for the progress of the memo. */
export function planProgress(plan: FinancialPlanInput | null) {
  const any = (xs: number[]) => xs.some((n) => n > 0);
  const parts = plan
    ? [
        plan.products.some((p) => p.unitPrice > 0 && any(p.quantities)),
        plan.directCosts.some((d) => d.unitCost > 0 && any(d.quantities)),
        plan.payroll.some((p) => p.baseSalaryMonthly > 0 && any(p.etp)),
        plan.externalCharges.some((c) => any(c.amounts)),
        plan.investments.some((i) => any(i.amounts)),
        plan.variableCosts.some((v) => v.unitCost > 0) && plan.sellingPrice > 0,
      ]
    : Array<boolean>(6).fill(false);
  return { done: parts.filter(Boolean).length, total: parts.length, parts };
}
