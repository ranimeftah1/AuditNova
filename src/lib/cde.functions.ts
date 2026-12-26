import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCdeAccount } from "@/lib/enterprise-access";
import { financialPlanSchema, type FinancialPlanInput } from "@/lib/financial-plan";
import {
  MEMO_CHAPTERS,
  MEMO_PARTS,
  memoSchemas,
  planProgress,
  progressOf,
  readContent,
  type MemoChapter,
  type MemoContent,
} from "@/lib/memo/content";

/**
 * The project memo (CDE): one project, six chapters. Five are kept in `cde_works`,
 * one row each; the sixth is the member's financial plan.
 */

const cdeAuth = [requireSupabaseAuth, requireCdeAccount] as const;
const partSchema = z.enum(MEMO_PARTS as [keyof MemoContent, ...(keyof MemoContent)[]]);
export const projectSchema = z.object({
  title: z.string().trim().min(2, "اكتب عنوان المشروع").max(200),
  summary: z.string().trim().max(8000),
});
export type MemoProject = z.infer<typeof projectSchema>;

type WorkRow = {
  module: string;
  project_title: string;
  payload: Json;
  report: Json;
  updated_at: string;
};
const typedOf = (payload: Json) =>
  (payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}) as Record<
    string,
    string | undefined
  >;

export async function readMemo(supabase: SupabaseClient<Database>, userId: string) {
  const [{ data, error }, { data: planRow }] = await Promise.all([
    supabase
      .from("cde_works")
      .select("module,project_title,payload,report,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase.from("financial_plans").select("payload").eq("user_id", userId).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as WorkRow[];
  const titled = rows.find((r) => r.project_title.trim());
  const project: MemoProject = {
    title: titled?.project_title ?? "",
    summary: titled ? (typedOf(titled.payload).projectSummary ?? "") : "",
  };
  const parts = Object.fromEntries(
    MEMO_PARTS.map((part) => {
      const row = rows.find((r) => r.module === part);
      const typed = row ? typedOf(row.payload) : {};
      return [
        part,
        readContent(part, row?.report, [typed.projectSummary ?? "", typed.extraNotes ?? ""]),
      ];
    }),
  ) as MemoContent;
  const plan = financialPlanSchema.safeParse(planRow?.payload);
  return { project, parts, plan: plan.success ? (plan.data as FinancialPlanInput) : null };
}

export type Memo = Awaited<ReturnType<typeof readMemo>>;

/** How many boxes of each chapter are written. */
export function memoProgress(memo: Memo) {
  return Object.fromEntries(
    MEMO_CHAPTERS.map((c) => [
      c,
      c === "financial" ? planProgress(memo.plan) : progressOf(c, memo.parts[c]),
    ]),
  ) as Record<MemoChapter, { done: number; total: number }>;
}

export const getMemo = createServerFn({ method: "GET" })
  .middleware([...cdeAuth])
  .handler(({ context }) => readMemo(context.supabase, context.userId));

/** The title and the idea are the same in every chapter: written once, kept on each row. */
export const saveMemoProject = createServerFn({ method: "POST" })
  .middleware([...cdeAuth])
  .inputValidator((d: unknown) => projectSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: rows, error } = await supabase
      .from("cde_works")
      .select("module,payload")
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    const values = (payload: Json) => ({
      project_title: data.title,
      payload: { ...typedOf(payload), projectTitle: data.title, projectSummary: data.summary },
    });
    const results = rows?.length
      ? await Promise.all(
          rows.map((r) =>
            supabase
              .from("cde_works")
              .update(values(r.payload))
              .eq("user_id", userId)
              .eq("module", r.module),
          ),
        )
      : [
          await supabase
            .from("cde_works")
            .insert({ user_id: userId, module: "market", ...values({}) }),
        ];
    const failed = results.find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { project: data };
  });

export const saveMemoPart = createServerFn({ method: "POST" })
  .middleware([...cdeAuth])
  .inputValidator((d: unknown) => {
    const { part, content } = z.object({ part: partSchema, content: z.unknown() }).parse(d);
    return { part, content: memoSchemas[part].parse(content) };
  })
  .handler(async ({ data, context }) => {
    // The project title and idea already on the row stay as they are.
    const { error } = await context.supabase.from("cde_works").upsert(
      {
        user_id: context.userId,
        module: data.part,
        report: { v: 2, content: data.content } as unknown as Json,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,module" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const suggestMemoPart = createServerFn({ method: "POST" })
  .middleware([...cdeAuth])
  .inputValidator((d: unknown) => z.object({ part: partSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { project, parts } = await readMemo(context.supabase, context.userId);
    if (project.title.length < 2 || project.summary.length < 20) {
      throw new Error("اكتب عنوان المشروع وفكرته أولاً (سطران يكفيان)");
    }
    const { [data.part]: _mine, ...others } = parts;
    try {
      const { suggestPart } = await import("@/lib/memo/suggest.server");
      return { part: data.part, content: await suggestPart(data.part, project, others) };
    } catch (e) {
      console.error("[memo] suggestion failed:", e instanceof Error ? e.message : e);
      throw new Error("لم يجب المساعد الآن. ما كتبته محفوظ: أكمل بيدك أو حاول بعد قليل.");
    }
  });
