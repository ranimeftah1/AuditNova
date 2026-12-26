import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import {
  calcG50,
  calcTls,
  calcInvoiceTotals,
  calcPayrollLine,
  sanitizeG50Lines,
  type G50Input,
  type G50Result,
} from "@/lib/tax/calculations";
import { MOCK_G50_INPUT, MOCK_INVOICE, MOCK_PAYROLL } from "@/lib/tax/mock-data";
import { IBS_RATES, INVOICE_NATURES, SCF_DEFAULT_ACCOUNTS } from "@/lib/tax/constants";
import { dbFail } from "@/lib/tax/db-error";
import { nextInvoiceNumber, PAYMENT_METHODS } from "@/lib/tax/invoicing";
import { creditFromPrevious, deriveG50Sources, monthEnd } from "@/lib/tax/journal";
import {
  removeInvoiceEntry,
  syncAllEntries,
  syncG50Entry,
  syncInvoiceEntry,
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

export const computeG50 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    const body = d as z.input<typeof G50InputSchema>;
    const cleaned = sanitizeG50Lines({
      tvaLines: body.tvaLines ?? [],
      payrollLines: body.payrollLines ?? [],
    });
    return G50InputSchema.parse({ ...body, ...cleaned });
  })
  .handler(async ({ data }) => {
    const input: G50Input = {
      year: data.year,
      month: data.month,
      tvaLines: data.tvaLines,
      payrollLines: data.payrollLines,
      tlsActivity: data.tlsActivity,
      tlsBase: data.tlsBase,
      ibsRegime: data.ibsRegime,
      ibsBase: data.ibsBase,
      previousIbsAnnual: data.previousIbsAnnual,
      tvaCreditCarried: data.tvaCreditCarried,
    };
    return { result: calcG50(input) as G50Result };
  });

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

export const getG50Declaration = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { year: number; month: number; ownerId?: string }) =>
    z.object({ year: z.number(), month: z.number(), ...OWNER }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { data: row, error } = await context.supabase
      .from("g50_declarations")
      .select("*")
      .eq("user_id", owner)
      .eq("period_year", data.year)
      .eq("period_month", data.month)
      .maybeSingle();
    if (error) dbFail(error.message);
    return { declaration: row };
  });

/** Saves a G50 for its owner; an accountant's save is a draft to approve. */
export async function saveG50For(context: Ctx, data: z.output<typeof G50InputSchema>) {
  const input: G50Input = {
    year: data.year,
    month: data.month,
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
  const owner = await resolveOwner(context, data.ownerId);
  const own = owner === context.userId;
  const payload = {
    user_id: owner,
    period_year: data.year,
    period_month: data.month,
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
    const [invoices, payments, last] = await Promise.all([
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
      db
        .from("tax_invoices")
        .select("invoice_number")
        .eq("user_id", owner)
        .eq("invoice_type", "sale")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    for (const r of [invoices, payments, last]) if (r.error) dbFail(r.error.message);
    const year = new Date(Date.now() + 3_600_000).getUTCFullYear();
    return {
      invoices: invoices.data ?? [],
      payments: payments.data ?? [],
      nextNumber: nextInvoiceNumber(last.data?.invoice_number, year),
    };
  });

/** Creates or updates an invoice and its journal entry. */
export async function saveInvoiceFor(context: Ctx, data: z.output<typeof InvoiceSchema>) {
  const totals = calcInvoiceTotals(data.lines, data.payment_method === "cash");
  const owner = await resolveOwner(context, data.ownerId);
  if (data.due_date && data.due_date < data.invoice_date) {
    throw new Error("أجل الدفع قبل تاريخ الفاتورة. صحّح أحدهما.");
  }
  if (data.invoice_type === "sale") {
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

export const listPayrollSlips = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(ownerInput)
  .handler(async ({ data: input, context }) => {
    const owner = await resolveOwner(context, input.ownerId);
    const { data, error } = await context.supabase
      .from("payroll_slips")
      .select("*")
      .eq("user_id", owner)
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false })
      .limit(60);
    if (error) dbFail(error.message);
    return { slips: data ?? [] };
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
    if (entryErr) throw new Error(entryErr.message);
    const lines = data.lines.map((l, i) => ({
      entry_id: entry.id,
      account_code: l.account_code,
      label: l.label ?? null,
      debit: l.debit,
      credit: l.credit,
      position: i,
    }));
    const { error: linesErr } = await context.supabase.from("scf_journal_lines").insert(lines);
    if (linesErr) throw new Error(linesErr.message);
    return { entry };
  });

/**
 * Everything the G50 page needs for one month: the saved declaration (if any),
 * the lines built from that month's invoices and payslips, and the TVA credit
 * brought forward from the previous month's declaration.
 */
export async function readG50Month(
  db: SupabaseClient<Database>,
  owner: string,
  year: number,
  month: number,
) {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const [decl, invoices, slips, prev] = await Promise.all([
    db
      .from("g50_declarations")
      .select("*")
      .eq("user_id", owner)
      .eq("period_year", year)
      .eq("period_month", month)
      .maybeSingle(),
    db
      .from("tax_invoices")
      .select("invoice_type, totals")
      .eq("user_id", owner)
      .gte("invoice_date", first)
      .lte("invoice_date", monthEnd(year, month)),
    db
      .from("payroll_slips")
      .select("employee_name, matricule, gross_salary, days_worked")
      .eq("user_id", owner)
      .eq("period_year", year)
      .eq("period_month", month)
      .order("employee_name"),
    db
      .from("g50_declarations")
      .select("computed_data")
      .eq("user_id", owner)
      .eq("period_year", prevYear)
      .eq("period_month", prevMonth)
      .maybeSingle(),
  ]);
  for (const r of [decl, invoices, slips, prev]) if (r.error) dbFail(r.error.message);
  const sources = deriveG50Sources(invoices.data ?? [], slips.data ?? []);
  return {
    declaration: decl.data,
    sources,
    counts: { invoices: invoices.data?.length ?? 0, slips: slips.data?.length ?? 0 },
    tvaCreditCarried: creditFromPrevious(prev.data?.computed_data ?? null),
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

export const searchLegalDocs = createServerFn({ method: "GET" })
  .inputValidator((d: { q?: string } | undefined) =>
    z.object({ q: z.string().max(200).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data }) => {
    const { LEGAL_DOCUMENTS_MOCK } = await import("@/lib/tax/mock-data");
    const filterMock = () => {
      const needle = data.q?.trim().toLowerCase();
      if (!needle) return [...LEGAL_DOCUMENTS_MOCK];
      return LEGAL_DOCUMENTS_MOCK.filter(
        (d) =>
          d.title.toLowerCase().includes(needle) ||
          d.content.toLowerCase().includes(needle) ||
          d.category.toLowerCase().includes(needle),
      );
    };

    const SUPABASE_URL = process.env.SUPABASE_URL;
    const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
      return { documents: filterMock(), source: "mock" as const };
    }

    try {
      const { createClient } = await import("@supabase/supabase-js");
      const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      let q = sb
        .from("tax_legal_documents")
        .select("id,title,category,year,content")
        .eq("is_published", true)
        .limit(20);
      if (data.q?.trim()) {
        const term = data.q.trim();
        q = q.or(`title.ilike.%${term}%,content.ilike.%${term}%`);
      }
      const { data: rows, error } = await q;
      if (error) dbFail(error.message);
      if ((rows ?? []).length > 0) return { documents: rows ?? [], source: "database" as const };
    } catch (e) {
      console.error("[searchLegalDocs]", e);
    }

    return { documents: filterMock(), source: "mock" as const };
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

export const calcAnnualTax = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        revenue: z.number().min(0),
        expenses: z.number().min(0),
        ibsRegime: z.enum(["standard", "production", "construction"]),
        tlsActivity: z.enum(["none", "mining", "pipeline"]).default("none"),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const profit = Math.max(0, data.revenue - data.expenses);
    const ibsRate = IBS_RATES[data.ibsRegime];
    // TAP was abolished by LF 2024 (art. 14); only the taxe locale de solidarité
    // remains, for mining (1.5%) and pipeline transport of hydrocarbons (3%).
    const tls = calcTls(data.revenue, data.tlsActivity);
    return {
      profit,
      ibs: Math.round(profit * ibsRate * 100) / 100,
      tls: tls.amount,
      ibsRate,
      tlsRate: tls.rate,
    };
  });
