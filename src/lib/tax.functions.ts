import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { allRows } from "@/lib/all-rows";
import { readCompanyTax } from "@/lib/company-tax";
import {
  calcG50,
  calcInvoiceTotals,
  calcPayrollLine,
  g50Span,
  roundDzd,
  sanitizeG50Lines,
  type G50Input,
  type InvoiceTotals,
} from "@/lib/tax/calculations";
import { MOCK_G50_INPUT, MOCK_INVOICE, MOCK_PAYROLL } from "@/lib/tax/mock-data";
import { INVOICE_NATURES, isSaleNature, SCF_DEFAULT_ACCOUNTS } from "@/lib/tax/constants";
import { dbFail } from "@/lib/tax/db-error";
import { nextInvoiceNumber, PAYMENT_METHODS } from "@/lib/tax/invoicing";
import { creditFromPrevious, deriveG50Sources, monthEnd, periodKey } from "@/lib/tax/journal";
import {
  removeInvoiceEntry,
  syncAllEntries,
  syncG50Entry,
  syncInvoiceEntry,
  syncPaymentsOf,
  syncPayrollMonth,
} from "@/lib/journal-sync";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const TvaLineSchema = z.object({
  label: z.string().max(200),
  baseHt: z.number().min(0),
  rateKey: z.enum(["standard", "reduced", "exempt"]),
  type: z.enum(["collectee", "deductible"]),
  source: z.enum(["invoices", "manual"]).optional(),
  invoiceIds: z.array(z.string().uuid()).max(5000).optional(),
});

const PayrollLineSchema = z.object({
  employeeName: z.string().min(1).max(120),
  matricule: z.string().max(50).optional(),
  grossSalary: z.number().min(0),
  daysWorked: z.number().int().min(0).max(31).optional(),
  source: z.enum(["payroll", "manual"]).optional(),
});

const OWNER = { ownerId: z.string().uuid().optional() };

const G50InputSchema = z.object({
  ...OWNER,
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
  tvaLines: z.array(TvaLineSchema).max(50),
  payrollLines: z.array(PayrollLineSchema).max(200),
  tlsActivity: z.enum(["none", "mining", "pipeline"]).default("none"),
  tlsBase: z.number().min(0).default(0),
  ibsRegime: z.enum(["standard", "production", "construction"]),
  ibsBase: z.number().min(0),
  previousIbsAnnual: z.number().min(0).optional(),
  tvaCreditCarried: z.number().min(0).optional(),
  notes: z.string().max(2000).optional(),
});

const InvoiceLineSchema = z.object({
  description: z.string().min(1).max(300),
  quantity: z.number().min(0),
  unitPrice: z.number().min(0),
  tvaRateKey: z.enum(["standard", "reduced", "exempt"]),
});

const InvoiceSchema = z.object({
  ...OWNER,
  id: z.string().uuid().optional(),
  invoice_number: z.string().min(1).max(50),
  invoice_date: z.string().date(),
  invoice_type: z.enum(["sale", "purchase"]).default("sale"),
  /** A credit note: the invoice it corrects. */
  credit_of: z.string().uuid().optional().nullable(),
  nature: z.enum(INVOICE_NATURES).default("goods"),
  seller_name: z.string().min(1).max(200),
  seller_nif: z.string().max(50).optional().nullable(),
  seller_nis: z.string().max(50).optional().nullable(),
  seller_rc: z.string().max(50).optional().nullable(),
  seller_ai: z.string().max(50).optional().nullable(),
  seller_address: z.string().max(500).optional().nullable(),
  buyer_name: z.string().min(1).max(200),
  buyer_nif: z.string().max(50).optional().nullable(),
  buyer_address: z.string().max(500).optional().nullable(),
  buyer_rc: z.string().max(50).optional().nullable(),
  buyer_nis: z.string().max(50).optional().nullable(),
  due_date: z.string().date().optional().nullable(),
  payment_method: z.enum(PAYMENT_METHODS).optional().nullable(),
  lines: z.array(InvoiceLineSchema).min(1).max(50),
  notes: z.string().max(1000).optional().nullable(),
});

const PayrollSlipSchema = z.object({
  ...OWNER,
  id: z.string().uuid().optional(),
  period_year: z.number().int().min(2000).max(2100),
  period_month: z.number().int().min(1).max(12),
  employee_name: z.string().min(1).max(120),
  matricule: z.string().max(50).optional().nullable(),
  job_title: z.string().max(120).optional().nullable(),
  hire_date: z.string().optional().nullable(),
  days_worked: z.number().int().min(0).max(31).default(26),
  gross_salary: z.number().min(0),
  employer_name: z.string().max(200).optional().nullable(),
  employer_nif: z.string().max(50).optional().nullable(),
  employer_address: z.string().max(500).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

const JournalLineSchema = z.object({
  account_code: z.string().min(1).max(20),
  label: z.string().max(200).optional(),
  debit: z.number().min(0),
  credit: z.number().min(0),
});

const JournalEntrySchema = z.object({
  ...OWNER,
  id: z.string().uuid().optional(),
  entry_date: z.string(),
  reference: z.string().max(50).optional().nullable(),
  description: z.string().min(1).max(500),
  lines: z.array(JournalLineSchema).min(2).max(20),
});

/** Optional input of the read functions: whose records to read (default: mine). */
const ownerInput = (d: unknown) => z.object(OWNER).parse(d ?? {});

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

/**
 * Whose records a call works on: the caller's own, or — for an accountant the
 * company has granted access to — the company's. The database rules enforce the
 * same thing; this check only gives a clear message instead of an empty list.
 */
export async function resolveOwner(ctx: Ctx, ownerId?: string): Promise<string> {
  if (!ownerId || ownerId === ctx.userId) return ctx.userId;
  const { data, error } = await ctx.supabase
    .from("client_access")
    .select("id")
    .eq("enterprise_id", ownerId)
    .eq("professional_id", ctx.userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) dbFail(error.message);
  if (!data) throw new Error("لا تملك صلاحية على ملف هذه المؤسسة");
  return ownerId;
}

export const listG50Declarations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const { data, error } = await context.supabase
      .from("g50_declarations")
      .select("*")
      .eq("user_id", owner)
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false })
      .limit(36);
    if (error) dbFail(error.message);
    return { declarations: data ?? [] };
  });

/** Saves a G50 for its owner; an accountant's save is a draft to approve. */
export async function saveG50For(context: Ctx, data: z.output<typeof G50InputSchema>) {
  const owner = await resolveOwner(context, data.ownerId);
  // The card decides the period and the kind of advance, not the page.
  const tax = await readCompanyTax(context.supabase, owner);
  const month = g50Span(data.year, data.month, tax.quarterly).last;
  const input: G50Input = {
    year: data.year,
    month,
    quarterly: tax.quarterly || undefined,
    advance: tax.advance ?? undefined,
    tvaLines: data.tvaLines,
    payrollLines: data.payrollLines,
    tlsActivity: data.tlsActivity,
    tlsBase: data.tlsBase,
    ibsRegime: data.ibsRegime,
    ibsBase: data.ibsBase,
    previousIbsAnnual: data.previousIbsAnnual,
    tvaCreditCarried: data.tvaCreditCarried,
  };
  const result = calcG50(input);
  const own = owner === context.userId;
  const payload = {
    user_id: owner,
    period_year: data.year,
    period_month: month,
    // The company's own save validates; an accountant's save is a draft to approve.
    status: own ? ("validated" as const) : ("draft" as const),
    ...(own ? { approval_status: "none" } : {}),
    input_data: input,
    computed_data: result,
    total_due: result.totalDue,
    deadline_date: result.deadline,
    notes: data.notes ?? null,
  };
  const { data: row, error } = await context.supabase
    .from("g50_declarations")
    .upsert(payload, { onConflict: "user_id,period_year,period_month" })
    .select()
    .single();
  if (error) dbFail(error.message);
  await syncG50Entry(context.supabase, owner, row);
  return { declaration: row, result };
}

export const saveG50Declaration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    const body = d as z.input<typeof G50InputSchema>;
    const cleaned = sanitizeG50Lines({
      tvaLines: body.tvaLines ?? [],
      payrollLines: body.payrollLines ?? [],
    });
    return G50InputSchema.parse({ ...body, ...cleaned });
  })
  .handler(async ({ data, context }) => saveG50For(context, data));

export const getMockG50Data = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const input = MOCK_G50_INPUT();
    return { input, result: calcG50(input) };
  });

export const listInvoices = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const db = context.supabase;
    const lastOf = (credit: boolean) => {
      const q = db
        .from("tax_invoices")
        .select("invoice_number")
        .eq("user_id", owner)
        .eq("invoice_type", "sale");
      return (credit ? q.not("credit_of", "is", null) : q.is("credit_of", null))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    };
    const [invoices, payments, last, lastCredit] = await Promise.all([
      db
        .from("tax_invoices")
        .select("*")
        .eq("user_id", owner)
        .order("invoice_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
      db
        .from("invoice_payments")
        .select("id,invoice_id,paid_on,amount_dzd,method,note")
        .eq("user_id", owner)
        .order("paid_on")
        .limit(1000),
      lastOf(false),
      lastOf(true),
    ]);
    for (const r of [invoices, payments, last, lastCredit]) if (r.error) dbFail(r.error.message);
    const year = new Date(Date.now() + 3_600_000).getUTCFullYear();
    const { workersAi } = await import("@/lib/workers-ai.server");
    return {
      /** The host gives the models that read a picture (not on a laptop). */
      readsPictures: workersAi() !== null,
      invoices: invoices.data ?? [],
      payments: payments.data ?? [],
      nextNumber: nextInvoiceNumber(last.data?.invoice_number, year),
      /** Credit notes have their own series. */
      nextCredit: nextInvoiceNumber(lastCredit.data?.invoice_number ?? "AV-2000-0000", year),
    };
  });

/** What is left to take away from an invoice, and how its TVA was counted. */
async function readCorrected(
  db: SupabaseClient<Database>,
  owner: string,
  id: string,
  except?: string,
) {
  let credits = db.from("tax_invoices").select("totals").eq("user_id", owner).eq("credit_of", id);
  if (except) credits = credits.neq("id", except);
  const [invoice, others] = await Promise.all([
    db
      .from("tax_invoices")
      .select("invoice_date,invoice_type,credit_of,totals")
      .eq("id", id)
      .eq("user_id", owner)
      .maybeSingle(),
    credits,
  ]);
  if (invoice.error) dbFail(invoice.error.message);
  if (others.error) dbFail(others.error.message);
  const ttc = (t: unknown) => Number((t as InvoiceTotals | null)?.totalTtc ?? 0);
  return {
    invoice: invoice.data,
    credited: roundDzd((others.data ?? []).reduce((s, c) => s + ttc(c.totals), 0)),
    total: ttc(invoice.data?.totals),
  };
}

/** Creates or updates an invoice and its journal entry. */
export async function saveInvoiceFor(context: Ctx, data: z.output<typeof InvoiceSchema>) {
  const owner = await resolveOwner(context, data.ownerId);
  const { vat } = await readCompanyTax(context.supabase, owner);
  const original = data.credit_of
    ? await readCorrected(context.supabase, owner, data.credit_of, data.id)
    : null;
  const totals = calcInvoiceTotals(
    data.lines,
    original
      ? // The TVA goes back the way it came; no money changes hands on the paper itself.
        { vatLost: Boolean((original.invoice?.totals as InvoiceTotals | null)?.vatLost) }
      : {
          cash: data.payment_method === "cash",
          purchase: data.invoice_type === "purchase",
          vatLost: !vat && data.invoice_type === "purchase",
          date: data.invoice_date,
        },
  );
  if (original) {
    const { invoice } = original;
    if (!invoice || invoice.credit_of || invoice.invoice_type !== data.invoice_type) {
      throw new Error("الفاتورة الأصلية غير موجودة.");
    }
    if (data.invoice_date < invoice.invoice_date) {
      throw new Error("تاريخ فاتورة الإنقاص قبل تاريخ الفاتورة الأصلية.");
    }
    if (totals.totalTtc > original.total - original.credited + 0.01) {
      throw new Error("المبلغ أكبر مما بقي على الفاتورة الأصلية. أنقص الكمية أو السعر.");
    }
  } else if (data.id) {
    const own = await readCorrected(context.supabase, owner, data.id);
    if (own.credited > totals.totalTtc + 0.01) {
      throw new Error("عليها فاتورة إنقاص أكبر من مبلغها الجديد. عدّل فاتورة الإنقاص أولاً.");
    }
  }
  if (data.due_date && data.due_date < data.invoice_date) {
    throw new Error("أجل الدفع قبل تاريخ الفاتورة. صحّح أحدهما.");
  }
  if (data.invoice_type === "sale") {
    if (!isSaleNature(data.nature)) throw new Error("طبيعة العملية لا تناسب فاتورة بيع.");
    // The decree asks for a series without gaps or repeats.
    let same = context.supabase
      .from("tax_invoices")
      .select("id")
      .eq("user_id", owner)
      .eq("invoice_type", "sale")
      .eq("invoice_number", data.invoice_number);
    if (data.id) same = same.neq("id", data.id);
    const { data: taken, error } = await same.limit(1);
    if (error) dbFail(error.message);
    if (taken?.length) {
      throw new Error("رقم الفاتورة مستعمل من قبل. أرقام فواتير البيع متسلسلة ولا تتكرر.");
    }
  }
  const { ownerId: _ownerId, id: _id, ...fields } = data;
  const payload = {
    ...fields,
    user_id: owner,
    lines: data.lines,
    totals,
  };
  let row;
  if (data.id) {
    const { data: updated, error } = await context.supabase
      .from("tax_invoices")
      .update(payload)
      .eq("id", data.id)
      .eq("user_id", owner)
      .select()
      .single();
    if (error) dbFail(error.message);
    row = updated;
    await syncPaymentsOf(context.supabase, owner, updated);
  } else {
    const { assertRoom } = await import("@/lib/plans.server");
    await assertRoom("invoices", owner, context.userId);
    const { data: inserted, error } = await context.supabase
      .from("tax_invoices")
      .insert(payload)
      .select()
      .single();
    if (error) dbFail(error.message);
    row = inserted;
  }
  await syncInvoiceEntry(context.supabase, owner, row);
  return { invoice: row, totals };
}

export const upsertInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => InvoiceSchema.parse(d))
  .handler(async ({ data, context }) => saveInvoiceFor(context, data));

export const deleteInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; ownerId?: string }) =>
    z.object({ id: z.string().uuid(), ...OWNER }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { count, error: credits } = await context.supabase
      .from("tax_invoices")
      .select("id", { count: "exact", head: true })
      .eq("credit_of", data.id);
    if (credits) dbFail(credits.message);
    if (count) throw new Error("لهذه الفاتورة فاتورة إنقاص. احذف فاتورة الإنقاص أولاً.");
    const { error } = await context.supabase
      .from("tax_invoices")
      .delete()
      .eq("id", data.id)
      .eq("user_id", owner);
    if (error) dbFail(error.message);
    await removeInvoiceEntry(context.supabase, owner, data.id);
    return { ok: true };
  });

export const getMockInvoiceData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ mock: MOCK_INVOICE }));

const PeriodSchema = z.object({
  ...OWNER,
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

/** The payslips of one month, and how many the last month before it had. */
export const listPayrollSlips = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof PeriodSchema>) => PeriodSchema.parse(d))
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const [slips, before] = await Promise.all([
      context.supabase
        .from("payroll_slips")
        .select("*")
        .eq("user_id", owner)
        .eq("period_year", data.year)
        .eq("period_month", data.month)
        .order("employee_name"),
      lastSlipsBefore(context.supabase, owner, data.year, data.month),
    ]);
    if (slips.error) dbFail(slips.error.message);
    const here = new Set((slips.data ?? []).map((s) => s.employee_name));
    const missing = before.filter((s) => !here.has(s.employee_name));
    return {
      slips: slips.data ?? [],
      previous: missing.length
        ? { year: before[0].period_year, month: before[0].period_month, count: missing.length }
        : null,
    };
  });

/** The slips of the last month that has some, before this one. */
async function lastSlipsBefore(
  db: SupabaseClient<Database>,
  owner: string,
  year: number,
  month: number,
) {
  const { data: last, error } = await db
    .from("payroll_slips")
    .select("period_year,period_month")
    .eq("user_id", owner)
    .or(`period_year.lt.${year},and(period_year.eq.${year},period_month.lt.${month})`)
    .order("period_year", { ascending: false })
    .order("period_month", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) dbFail(error.message);
  if (!last) return [];
  const { data, error: readErr } = await db
    .from("payroll_slips")
    .select("*")
    .eq("user_id", owner)
    .eq("period_year", last.period_year)
    .eq("period_month", last.period_month);
  if (readErr) dbFail(readErr.message);
  return data ?? [];
}

/** Starts a month from the slips of the one before: same people, same pay, recomputed. */
export const copyPayrollMonth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof PeriodSchema>) => PeriodSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const owner = await resolveOwner(context, data.ownerId);
    const before = await lastSlipsBefore(supabase, owner, data.year, data.month);
    const { data: here, error } = await supabase
      .from("payroll_slips")
      .select("employee_name")
      .eq("user_id", owner)
      .eq("period_year", data.year)
      .eq("period_month", data.month);
    if (error) dbFail(error.message);
    const known = new Set((here ?? []).map((s) => s.employee_name));
    const { assertRoom } = await import("@/lib/plans.server");
    let copied = 0;
    for (const old of before) {
      if (known.has(old.employee_name)) continue;
      await assertRoom("payslips", owner, userId);
      const { id: _id, created_at: _c, updated_at: _u, ...slip } = old;
      const c = calcPayrollLine({
        employeeName: old.employee_name,
        grossSalary: Number(old.gross_salary),
      });
      const { error: addErr } = await supabase.from("payroll_slips").insert({
        ...slip,
        period_year: data.year,
        period_month: data.month,
        cnas_employee: c.cnasEmployee,
        cnas_employer: c.cnasEmployer,
        irg: c.irg,
        net_salary: c.netSalary,
      });
      if (addErr) dbFail(addErr.message);
      copied += 1;
    }
    if (copied) await syncPayrollMonth(supabase, owner, data.year, data.month);
    return { copied };
  });

export const upsertPayrollSlip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => PayrollSlipSchema.parse(d))
  .handler(async ({ data, context }) => {
    const computed = calcPayrollLine({
      employeeName: data.employee_name,
      matricule: data.matricule ?? undefined,
      grossSalary: data.gross_salary,
      daysWorked: data.days_worked,
    });
    const owner = await resolveOwner(context, data.ownerId);
    const payload = {
      user_id: owner,
      period_year: data.period_year,
      period_month: data.period_month,
      employee_name: data.employee_name,
      matricule: data.matricule ?? null,
      job_title: data.job_title ?? null,
      hire_date: data.hire_date ?? null,
      days_worked: data.days_worked,
      gross_salary: computed.grossSalary,
      cnas_employee: computed.cnasEmployee,
      cnas_employer: computed.cnasEmployer,
      irg: computed.irg,
      net_salary: computed.netSalary,
      employer_name: data.employer_name ?? null,
      employer_nif: data.employer_nif ?? null,
      employer_address: data.employer_address ?? null,
      notes: data.notes ?? null,
    };
    // A slip moved to another month changes the payroll entry of both months.
    let previous: { period_year: number; period_month: number } | null = null;
    if (data.id) {
      const { data: old } = await context.supabase
        .from("payroll_slips")
        .select("period_year, period_month")
        .eq("id", data.id)
        .eq("user_id", owner)
        .maybeSingle();
      previous = old;
    }
    let row;
    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("payroll_slips")
        .update(payload)
        .eq("id", data.id)
        .eq("user_id", owner)
        .select()
        .single();
      if (error) dbFail(error.message);
      row = updated;
    } else {
      const { assertRoom } = await import("@/lib/plans.server");
      await assertRoom("payslips", owner, context.userId);
      const { data: inserted, error } = await context.supabase
        .from("payroll_slips")
        .insert(payload)
        .select()
        .single();
      if (error) dbFail(error.message);
      row = inserted;
    }
    await syncPayrollMonth(context.supabase, owner, data.period_year, data.period_month);
    if (
      previous &&
      (previous.period_year !== data.period_year || previous.period_month !== data.period_month)
    ) {
      await syncPayrollMonth(context.supabase, owner, previous.period_year, previous.period_month);
    }
    return { slip: row, computed };
  });

export const deletePayrollSlip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; ownerId?: string }) =>
    z.object({ id: z.string().uuid(), ...OWNER }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { data: removed, error } = await context.supabase
      .from("payroll_slips")
      .delete()
      .eq("id", data.id)
      .eq("user_id", owner)
      .select("period_year, period_month");
    if (error) dbFail(error.message);
    for (const r of removed ?? []) {
      await syncPayrollMonth(context.supabase, owner, r.period_year, r.period_month);
    }
    return { ok: true };
  });

export const getMockPayrollData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => ({ mock: MOCK_PAYROLL }));

export const initScfAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const { count, error: countErr } = await context.supabase
      .from("scf_accounts")
      .select("*", { count: "exact", head: true })
      .eq("user_id", owner);
    if (countErr) throw new Error(countErr.message);
    if ((count ?? 0) > 0) return { initialized: false, count: count ?? 0 };
    const rows = SCF_DEFAULT_ACCOUNTS.map((a) => ({
      user_id: owner,
      code: a.code,
      label: a.label,
      class_num: a.class,
      is_system: true,
    }));
    const { error } = await context.supabase.from("scf_accounts").insert(rows);
    if (error) dbFail(error.message);
    return { initialized: true, count: rows.length };
  });

export const listScfAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const { data, error } = await context.supabase
      .from("scf_accounts")
      .select("*")
      .eq("user_id", owner)
      .order("code");
    if (error) dbFail(error.message);
    return { accounts: data ?? [] };
  });

export const listJournalEntries = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const { data, error } = await context.supabase
      .from("scf_journal_entries")
      .select("*, scf_journal_lines(*)")
      .eq("user_id", owner)
      .order("entry_date", { ascending: false })
      .limit(50);
    if (error) dbFail(error.message);
    return { entries: data ?? [] };
  });

export const upsertJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => JournalEntrySchema.parse(d))
  .handler(async ({ data, context }) => {
    const totalDebit = data.lines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = data.lines.reduce((s, l) => s + l.credit, 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      throw new Error("القيد غير متوازن: مجموع المدين يجب أن يساوي مجموع الدائن");
    }
    const owner = await resolveOwner(context, data.ownerId);
    const { data: entry, error: entryErr } = await context.supabase
      .from("scf_journal_entries")
      .insert({
        user_id: owner,
        entry_date: data.entry_date,
        reference: data.reference ?? null,
        description: data.description,
      })
      .select()
      .single();
    if (entryErr) dbFail(entryErr.message);
    const lines = data.lines.map((l, i) => ({
      entry_id: entry.id,
      account_code: l.account_code,
      label: l.label ?? null,
      debit: l.debit,
      credit: l.credit,
      position: i,
    }));
    const { error: linesErr } = await context.supabase.from("scf_journal_lines").insert(lines);
    if (linesErr) {
      // An entry without its lines would stay in the journal for nothing.
      await context.supabase.from("scf_journal_entries").delete().eq("id", entry.id);
      dbFail(linesErr.message);
    }
    return { entry };
  });

/** Invoices of earlier months that a saved return brought back on its own line. */
export const broughtBack = (input: unknown): string[] =>
  ((input as G50Input | null)?.tvaLines ?? [])
    .filter((l) => l.source !== "invoices")
    .flatMap((l) => l.invoiceIds ?? []);

/**
 * Everything the G50 page needs for one return: the saved declaration (if any), the
 * lines built from the invoices and payslips of its month or quarter, and the TVA
 * credit brought forward from the return before it.
 */
export async function readG50Month(
  db: SupabaseClient<Database>,
  owner: string,
  year: number,
  month: number,
) {
  const tax = await readCompanyTax(db, owner);
  const { first, last, quarter, previous } = g50Span(year, month, tax.quarterly);
  const [decl, all, slips, prev, others] = await Promise.all([
    db
      .from("g50_declarations")
      .select("*")
      .eq("user_id", owner)
      .eq("period_year", year)
      .eq("period_month", last)
      .maybeSingle(),
    allRows((a, b) =>
      db
        .from("tax_invoices")
        .select("id, invoice_type, credit_of, totals")
        .eq("user_id", owner)
        .gte("invoice_date", `${periodKey(year, first)}-01`)
        .lte("invoice_date", monthEnd(year, last))
        .order("id")
        .range(a, b),
    ),
    db
      .from("payroll_slips")
      .select("employee_name, matricule, gross_salary, days_worked")
      .eq("user_id", owner)
      .eq("period_year", year)
      .gte("period_month", first)
      .lte("period_month", last)
      .order("period_month")
      .order("employee_name"),
    db
      .from("g50_declarations")
      .select("computed_data")
      .eq("user_id", owner)
      .eq("period_year", previous.year)
      .eq("period_month", previous.month)
      .maybeSingle(),
    db
      .from("g50_declarations")
      .select("period_year, period_month, input_data")
      .eq("user_id", owner)
      .gte("period_year", year)
      .lte("period_year", year + 1),
  ]);
  for (const r of [decl, slips, prev, others]) if (r.error) dbFail(r.error.message);
  // A purchase whose TVA was brought back in a later return is not deducted again here.
  const later = new Set(
    (others.data ?? [])
      .filter((d) => periodKey(d.period_year, d.period_month) > periodKey(year, last))
      .flatMap((d) => broughtBack(d.input_data)),
  );
  const invoices = all.filter((i) => !later.has(i.id));
  const sources = deriveG50Sources(tax.vat ? invoices : [], slips.data ?? []);
  const cash = invoices.filter((i) => i.invoice_type !== "purchase");
  return {
    declaration: decl.data,
    sources,
    counts: { invoices: invoices.length, slips: slips.data?.length ?? 0 },
    tvaCreditCarried: creditFromPrevious(prev.data?.computed_data ?? null),
    /** Stamp duty taken from customers who paid in cash. */
    stampDuty: roundDzd(
      cash.reduce((sum, i) => sum + Number((i.totals as InvoiceTotals | null)?.stampDuty ?? 0), 0),
    ),
    tax,
    period: { first, last, quarter },
  };
}

export const getG50Month = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { year: number; month: number; ownerId?: string }) =>
    z
      .object({
        year: z.number().int().min(2000).max(2100),
        month: z.number().int().min(1).max(12),
        ...OWNER,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    return readG50Month(context.supabase, owner, data.year, data.month);
  });

/** Writes the journal entries of invoices, payslips and G50s saved before phase 2b. */
export const generateEntriesFromData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    return syncAllEntries(context.supabase, owner);
  });

/** Texts the administration has added to the library, next to the rules in the code. */
export const listLegalTexts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("tax_legal_documents")
      .select("id,title,category,year,content")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) dbFail(error.message);
    return data ?? [];
  });

export const shareOpportunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { opportunityId: string; sharedWith: string; permission?: string }) =>
    z
      .object({
        opportunityId: z.string().uuid(),
        sharedWith: z.string().uuid(),
        permission: z.enum(["view", "edit"]).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: opp, error: oppErr } = await context.supabase
      .from("investment_opportunities")
      .select("id")
      .eq("id", data.opportunityId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (oppErr || !opp) throw new Error("الفرصة غير موجودة");
    const { data: row, error } = await context.supabase
      .from("opportunity_shares")
      .upsert(
        {
          opportunity_id: data.opportunityId,
          owner_id: context.userId,
          shared_with: data.sharedWith,
          permission: data.permission ?? "view",
        },
        { onConflict: "opportunity_id,shared_with" },
      )
      .select()
      .single();
    if (error) dbFail(error.message);
    await context.supabase.from("notifications").insert({
      user_id: data.sharedWith,
      title: "مشاركة فرصة استثمار",
      body: "تمت مشاركة فرصة استثمار معك",
      link: "/dashboard/evaluation",
    });
    return { share: row };
  });

export const exportOpportunityPdfData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: opp, error } = await context.supabase
      .from("investment_opportunities")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !opp) throw new Error("الفرصة غير موجودة");
    return { opportunity: opp };
  });

export const analyzeOpportunityWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: opp, error } = await context.supabase
      .from("investment_opportunities")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !opp) throw new Error("الفرصة غير موجودة");
    const summary = [
      `شركة: ${opp.company_name}`,
      `القطاع: ${opp.sector ?? "—"}`,
      `المرحلة: ${opp.stage ?? "—"}`,
      `حجم الصفقة: ${opp.ticket_size_dzd ?? "—"} DZD`,
      `التقييم: ${opp.valuation_dzd ?? "—"} DZD`,
      `الدرجة الكلية: ${opp.score_overall ?? "—"}/100`,
      `التوصية: ${opp.recommendation}`,
      `الوصف: ${opp.description ?? ""}`,
    ].join("\n");
    const { data: thread, error: threadErr } = await context.supabase
      .from("chat_threads")
      .insert({ user_id: context.userId, title: `تحليل: ${opp.company_name}` })
      .select()
      .single();
    if (threadErr) throw new Error(threadErr.message);
    await context.supabase.from("chat_messages").insert({
      thread_id: thread.id,
      user_id: context.userId,
      role: "user",
      parts: [
        {
          type: "text",
          text: `حلّل فرصة الاستثمار التالية وقدّم تقييماً مالياً وقانونياً:\n\n${summary}`,
        },
      ] as never,
    });
    return { threadId: thread.id };
  });
