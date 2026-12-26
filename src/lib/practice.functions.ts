import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStudentAccount } from "@/lib/academic-access";
import type { G50Result, InvoiceTotals } from "@/lib/tax/calculations";
import { checkTraining, TRAINING_PERIOD, type TrainingRecords } from "@/lib/student/training";

/** Exercises and the training company. */

export const practiceScores = createServerFn({ method: "GET" })
  .middleware([requireStudentAccount])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("practice_scores")
      .select("topic,attempts,correct,streak,best_streak")
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const recordPractice = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .inputValidator((d: unknown) =>
    z.object({ topic: z.string().regex(/^[a-z_]{2,30}$/), correct: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("record_practice", {
      _topic: data.topic,
      _correct: data.correct,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Reads the student's own records for the training month and compares them with the papers. */
export const trainingState = createServerFn({ method: "GET" })
  .middleware([requireStudentAccount])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { year, month } = TRAINING_PERIOD;
    const [invoices, slips, g50, entries, closing] = await Promise.all([
      supabase
        .from("tax_invoices")
        .select("invoice_number,invoice_date,invoice_type,nature,totals")
        .eq("user_id", userId),
      supabase
        .from("payroll_slips")
        .select("employee_name,gross_salary")
        .eq("user_id", userId)
        .eq("period_year", year)
        .eq("period_month", month),
      supabase
        .from("g50_declarations")
        .select("computed_data,status")
        .eq("user_id", userId)
        .eq("period_year", year)
        .eq("period_month", month)
        .maybeSingle(),
      supabase
        .from("scf_journal_entries")
        .select("scf_journal_lines(account_code,debit,credit)")
        .eq("user_id", userId),
      supabase
        .from("month_closings")
        .select("stock_goods")
        .eq("user_id", userId)
        .eq("period_year", year)
        .eq("period_month", month)
        .maybeSingle(),
    ]);
    const failed =
      invoices.error ?? slips.error ?? g50.error ?? entries.error ?? closing.error;
    if (failed) throw new Error(failed.message);
    const balance = (code: string) =>
      (entries.data ?? [])
        .flatMap((e) => e.scf_journal_lines)
        .filter((l) => l.account_code === code)
        .reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0);
    const result = g50.data?.computed_data as unknown as G50Result | undefined;
    const records: TrainingRecords = {
      invoices: (invoices.data ?? []).map((i) => {
        const t = i.totals as unknown as InvoiceTotals;
        return {
          invoice_number: i.invoice_number,
          invoice_date: i.invoice_date,
          invoice_type: i.invoice_type,
          nature: i.nature ?? "goods",
          totalHt: Number(t?.totalHt ?? 0),
          totalTva: Number(t?.totalTva ?? 0),
        };
      }),
      slips: (slips.data ?? []).map((s) => ({
        employee_name: s.employee_name,
        gross_salary: Number(s.gross_salary),
      })),
      g50: result
        ? {
            tvaNet: result.tva.net,
            irg: result.payroll.totalIrg,
            validated: g50.data?.status !== "draft",
          }
        : null,
      clients: balance("411"),
      suppliers: -balance("401"),
      closing: closing.data ? { stock: Number(closing.data.stock_goods) } : null,
    };
    return { tasks: checkTraining(records) };
  });

export const resetTraining = createServerFn({ method: "POST" })
  .middleware([requireStudentAccount])
  .handler(async ({ context }) => {
    const { eraseTraining } = await import("@/lib/student/training.server");
    // With the student's own rights: only their own records can go.
    await eraseTraining(context.supabase, context.userId);
    return { ok: true };
  });
