import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireStudentAccount } from "@/lib/academic-access";
import { readMemo } from "@/lib/cde.functions";
import { GRAD_PATHS, type GradPath } from "@/lib/student/paths";
import {
  readWork,
  STUDENT_TOOLS,
  workSchemas,
  type StudentTool,
  type StudentWorks,
} from "@/lib/student/works";

/** The student's file: the path chosen, the work done along it, and who supervises it. */

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();
const infoText = z.string().trim().max(200).default("");
export const studentInfoSchema = z.object({
  university: infoText,
  field: infoText,
  level: z.enum(["", "licence", "master", "engineer", "doctorate"]).default(""),
  /** Names as they go on the cover, the student first. */
  students: z.string().trim().max(600).default(""),
  supervisor: infoText,
});
export type StudentInfo = z.infer<typeof studentInfoSchema>;

const journeySchema = z.object({
  path: z.enum(GRAD_PATHS).nullable(),
  info: studentInfoSchema,
  stepsDone: z.array(z.string().regex(/^[a-z_]{2,30}$/)).max(200),
  registerBy: day,
  defenseOn: day,
});
export type Journey = z.infer<typeof journeySchema> & { graduatedAt: string | null };

const toolSchema = z.enum(STUDENT_TOOLS as [StudentTool, ...StudentTool[]]);

export async function readStudentFile(supabase: SupabaseClient<Database>, userId: string) {
  const [journeyRow, workRows, memo] = await Promise.all([
    supabase
      .from("student_journeys")
      .select("path,info,steps_done,register_by,defense_on,graduated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("student_works").select("module,content").eq("user_id", userId),
    readMemo(supabase, userId),
  ]);
  if (journeyRow.error) throw new Error(journeyRow.error.message);
  if (workRows.error) throw new Error(workRows.error.message);
  const j = journeyRow.data;
  const info = studentInfoSchema.safeParse(j?.info ?? {});
  const journey: Journey = {
    path: (j?.path as GradPath | null | undefined) ?? null,
    info: info.success ? info.data : studentInfoSchema.parse({}),
    stepsDone: j?.steps_done ?? [],
    registerBy: j?.register_by ?? null,
    defenseOn: j?.defense_on ?? null,
    graduatedAt: j?.graduated_at ?? null,
  };
  const works = Object.fromEntries(
    STUDENT_TOOLS.map((tool) => [
      tool,
      readWork(tool, workRows.data?.find((r) => r.module === tool)?.content),
    ]),
  ) as StudentWorks;
  return { journey, works, memo };
}
export type StudentFile = Awaited<ReturnType<typeof readStudentFile>>;

export const getStudentFile = createServerFn({ method: "GET" })
  .middleware([requireStudentAccount])
  .handler(({ context }) => readStudentFile(context.supabase, context.userId));

export const saveJourney = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .inputValidator((d: unknown) => journeySchema.parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("student_journeys").upsert({
      user_id: context.userId,
      path: data.path,
      info: data.info as Json,
      // Steps of another path are kept: a student who comes back finds them ticked.
      steps_done: [...new Set(data.stepsDone)],
      register_by: data.registerBy,
      defense_on: data.defenseOn,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const saveStudentWork = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .inputValidator((d: unknown) => {
    const { tool, content } = z.object({ tool: toolSchema, content: z.unknown() }).parse(d);
    return { tool, content: workSchemas[tool].parse(content) };
  })
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("student_works").upsert({
      user_id: context.userId,
      module: data.tool,
      content: { v: 1, content: data.content } as unknown as Json,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Ideas for the empty boxes of the research plan or of the innovation chapter. */
export const suggestStudentWork = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .inputValidator((d: unknown) => z.object({ tool: z.enum(["research", "innovation"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { works, memo } = await readStudentFile(context.supabase, context.userId);
    const { suggestWork } = await import("@/lib/student/suggest.server");
    return { content: await suggestWork(context.userId, data.tool, works, memo) };
  });

/**
 * The project becomes a company: the account changes type and keeps the memo.
 * What was recorded for training is erased, so it never mixes with real books.
 */
export const graduateToCompany = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .inputValidator((d: unknown) => z.object({ as: z.enum(["micro", "startup"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { journey, memo } = await readStudentFile(supabase, userId);
    if (!journey.path || journey.path === "academic") {
      throw new Error("اختر أولاً مساراً ينتهي بمؤسسة أو براءة اختراع");
    }
    if (memo.project.title.trim().length < 2) {
      throw new Error("اكتب اسم المشروع أولاً: يصبح اسم مؤسستك");
    }
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { eraseTraining } = await import("@/lib/student/training.server");
    await eraseTraining(db, userId);

    if (data.as === "startup") {
      // A startup keeps its canvas in its own table: bring the student's one along.
      const { data: canvas } = await db
        .from("cde_works")
        .select("project_title,payload,report")
        .eq("user_id", userId)
        .eq("module", "bmc")
        .maybeSingle();
      const { error } = await db.from("startup_works").upsert(
        {
          user_id: userId,
          module: "bmc",
          project_title: memo.project.title,
          payload: {
            ...((canvas?.payload as Record<string, Json> | null) ?? {}),
            projectTitle: memo.project.title,
            projectSummary: memo.project.summary,
          },
          report: canvas?.report ?? {},
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,module" },
      );
      if (error) throw new Error(error.message);
    }

    const { data: company } = await db
      .from("companies")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (!company) {
      const { error } = await db.from("companies").insert({
        user_id: userId,
        legal_name: memo.project.title.slice(0, 200),
        description: memo.project.summary.slice(0, 2000) || null,
      });
      if (error) throw new Error(error.message);
    }

    const { error: pErr } = await db
      .from("profiles")
      .update({
        account_type: "enterprise",
        account_subtype: data.as === "startup" ? "Startup" : "Micro Enterprise",
      })
      .eq("id", userId);
    if (pErr) throw new Error(pErr.message);
    const { error: jErr } = await db
      .from("student_journeys")
      .update({ graduated_at: new Date().toISOString() })
      .eq("user_id", userId);
    if (jErr) throw new Error(jErr.message);
    return { ok: true };
  });
