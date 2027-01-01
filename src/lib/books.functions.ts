import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import { syncPaymentEntry, writeSourceEntry } from "@/lib/journal-sync";
import { resolveOwner } from "@/lib/tax.functions";
import { roundDzd, toPay, type InvoiceTotals } from "@/lib/tax/calculations";
import { dbFail } from "@/lib/tax/db-error";
import { PAYMENT_METHODS } from "@/lib/tax/invoicing";
import { monthEnd, periodKey } from "@/lib/tax/journal";
import { stockEntry, type AccountTotal } from "@/lib/tax/statements";

/** Payments of invoices, the books of a period, and closing a month. */

type Db = SupabaseClient<Database>;
const OWNER = { ownerId: z.string().uuid().optional() };
const day = z.string().date();
/** Today in Algeria. */
const today = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

// Payments ---------------------------------------------------------------------

export const addInvoicePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        invoiceId: z.string().uuid(),
        paidOn: day,
        amount: z.number().positive().max(1e11),
        method: z.enum(PAYMENT_METHODS),
        note: z.string().trim().max(300).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    if (data.paidOn > today()) throw new Error("تاريخ الدفع لم يحن بعد. سجّله يوم يصل المال.");
    const [invoice, paid, credits] = await Promise.all([
      db
        .from("tax_invoices")
        .select("invoice_number,invoice_type,nature,credit_of,seller_name,buyer_name,totals")
        .eq("id", data.invoiceId)
        .eq("user_id", owner)
        .maybeSingle(),
      db.from("invoice_payments").select("amount_dzd").eq("invoice_id", data.invoiceId),
      db.from("tax_invoices").select("totals").eq("credit_of", data.invoiceId),
    ]);
    if (invoice.error) dbFail(invoice.error.message);
    if (paid.error) dbFail(paid.error.message);
    if (credits.error) dbFail(credits.error.message);
    if (!invoice.data || invoice.data.credit_of) throw new Error("الفاتورة غير موجودة");
    const before =
      (paid.data ?? []).reduce((s, p) => s + Number(p.amount_dzd), 0) +
      (credits.data ?? []).reduce((s, c) => s + toPay(c.totals as InvoiceTotals | null), 0);
    const left = roundDzd(toPay(invoice.data.totals as InvoiceTotals | null) - before);
    if (data.amount > left + 0.01) {
      throw new Error("المبلغ أكبر مما بقي على الفاتورة. راجع المبلغ أو الدفعات السابقة.");
    }
    const { data: row, error } = await db
      .from("invoice_payments")
      .insert({
        user_id: owner,
        invoice_id: data.invoiceId,
        paid_on: data.paidOn,
        amount_dzd: roundDzd(data.amount),
        method: data.method,
        note: data.note || null,
        created_by: context.userId,
      })
      .select("id,paid_on,amount_dzd,method")
      .single();
    if (error) dbFail(error.message);
    await syncPaymentEntry(db, owner, row, invoice.data);
    return { id: row.id };
  });

/** The database removes the entry of a payment with it. */
export const deleteInvoicePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...OWNER, id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { error } = await context.supabase
      .from("invoice_payments")
      .delete()
      .eq("id", data.id)
      .eq("user_id", owner);
    if (error) dbFail(error.message);
    return { ok: true };
  });

// The books of a period ----------------------------------------------------------

const ENTRY =
  "id,entry_date,reference,description,source_type,scf_journal_lines(account_code,label,debit,credit,position)";
/** More than this is a sign the period is too long for one page. */
const MOST_ENTRIES = 5000;

export async function entriesPage(
  db: Db,
  owner: string,
  from: string,
  to: string,
  start: number,
  size: number,
): Promise<BookEntry[]> {
  const { data, error } = await db
    .from("scf_journal_entries")
    .select(ENTRY)
    .eq("user_id", owner)
    .gte("entry_date", from)
    .lte("entry_date", to)
    .order("entry_date")
    .order("created_at")
    .order("id")
    .range(start, start + size - 1);
  if (error) dbFail(error.message);
  return (data ?? []).map((e) => ({
    id: e.id,
    date: e.entry_date,
    reference: e.reference,
    description: e.description,
    source: e.source_type,
    lines: [...e.scf_journal_lines]
      .sort((a, b) => a.position - b.position)
      .map((l) => ({
        account_code: l.account_code,
        label: l.label,
        debit: Number(l.debit),
        credit: Number(l.credit),
      })),
  }));
}

async function entriesOf(db: Db, owner: string, from: string, to: string) {
  const page = 500;
  const all: BookEntry[] = [];
  for (let start = 0; start < MOST_ENTRIES; start += page) {
    const rows = await entriesPage(db, owner, from, to, start, page);
    all.push(...rows);
    if (rows.length < page) break;
  }
  return all;
}
export type BookEntry = {
  id: string;
  date: string;
  reference: string | null;
  description: string;
  source: string | null;
  lines: { account_code: string; label: string | null; debit: number; credit: number }[];
};

export async function totalsOf(
  db: Db,
  owner: string,
  from: string | null,
  to: string,
): Promise<AccountTotal[]> {
  const { data, error } = await db.rpc("account_totals", {
    p_owner: owner,
    p_from: from as string,
    p_to: to,
  });
  if (error) dbFail(error.message);
  return (data ?? []).map((r) => ({
    account_code: r.account_code,
    debit: roundDzd(Number(r.debit)),
    credit: roundDzd(Number(r.credit)),
  }));
}

const dayBefore = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** A year or a month: `month` 0 is the whole year. */
export const readBooks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        year: z.number().int().min(2000).max(2100),
        month: z.number().int().min(0).max(12),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const { year, month } = data;
    const from = `${year}-${String(month || 1).padStart(2, "0")}-01`;
    const to = monthEnd(year, month || 12);
    const [entries, opening, period, yearToDate, accounts, closings, months] = await Promise.all([
      entriesOf(db, owner, from, to),
      totalsOf(db, owner, null, dayBefore(from)),
      totalsOf(db, owner, from, to),
      totalsOf(db, owner, `${year}-01-01`, to),
      db.from("scf_accounts").select("code,label,class_num").eq("user_id", owner).order("code"),
      db
        .from("month_closings")
        .select("period_year,period_month,stock_goods,stock_materials,closed_at,closed_by")
        .eq("user_id", owner)
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false }),
      db.rpc("open_months", { p_owner: owner, p_to: today() }),
    ]);
    if (accounts.error) dbFail(accounts.error.message);
    if (closings.error) dbFail(closings.error.message);
    if (months.error) dbFail(months.error.message);
    return {
      from,
      to,
      entries,
      cut: entries.length >= MOST_ENTRIES,
      opening,
      period,
      yearToDate,
      accounts: accounts.data ?? [],
      closings: (closings.data ?? []).map((c) => ({
        key: periodKey(c.period_year, c.period_month),
        closedAt: c.closed_at,
        byOwner: c.closed_by === owner,
      })),
      openMonths: (months.data ?? []).map((m) => periodKey(m.period_year, m.period_month)),
      isOwner: owner === context.userId,
    };
  });
export type Books = Awaited<ReturnType<typeof readBooks>>;

// Closing a month ------------------------------------------------------------------

const monthInput = (d: unknown) =>
  z
    .object({
      ...OWNER,
      year: z.number().int().min(2000).max(2100),
      month: z.number().int().min(1).max(12),
    })
    .parse(d);

/** What the person checks before closing. */
export const checkMonth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(monthInput)
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const { year, month } = data;
    const from = `${periodKey(year, month)}-01`;
    const to = monthEnd(year, month);
    const head = { count: "exact" as const, head: true };
    const [invoices, slips, g50, totals, months, company] = await Promise.all([
      db
        .from("tax_invoices")
        .select("id", head)
        .eq("user_id", owner)
        .gte("invoice_date", from)
        .lte("invoice_date", to),
      db
        .from("payroll_slips")
        .select("id", head)
        .eq("user_id", owner)
        .eq("period_year", year)
        .eq("period_month", month),
      db
        .from("g50_declarations")
        .select("status,approval_status")
        .eq("user_id", owner)
        .eq("period_year", year)
        .eq("period_month", month)
        .maybeSingle(),
      totalsOf(db, owner, null, to),
      db.rpc("open_months", { p_owner: owner, p_to: to }),
      db.from("companies").select("tax_regime").eq("user_id", owner).maybeSingle(),
    ]);
    for (const r of [invoices, slips, g50, months, company]) if (r.error) dbFail(r.error.message);
    const balance = (code: string) => {
      const r = totals.find((t) => t.account_code === code);
      return r ? roundDzd(r.debit - r.credit) : 0;
    };
    const all = totals.reduce((s, t) => s + t.debit - t.credit, 0);
    const key = periodKey(year, month);
    return {
      invoices: invoices.count ?? 0,
      slips: slips.count ?? 0,
      g50: g50.data
        ? g50.data.status === "validated"
          ? ("validated" as const)
          : g50.data.approval_status === "requested"
            ? ("waiting" as const)
            : ("draft" as const)
        : ("none" as const),
      regime: company.data?.tax_regime ?? null,
      balanced: Math.abs(all) < 0.01,
      goods: { opening: balance("30"), bought: balance("380") },
      materials: { opening: balance("31"), bought: balance("381") },
      /** Earlier months still open: they are closed with this one. */
      earlier: (months.data ?? [])
        .map((m) => periodKey(m.period_year, m.period_month))
        .filter((k) => k < key),
      over: today() > to,
    };
  });

const amount = z.number().min(0).max(1e13).default(0);

/**
 * Closes a month and every earlier month still open. The stock counted on the
 * last day is booked first: it gives the cost of what was sold.
 */
export const closeMonth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        year: z.number().int().min(2000).max(2100),
        month: z.number().int().min(1).max(12),
        stockGoods: amount,
        stockMaterials: amount,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const { year, month } = data;
    const to = monthEnd(year, month);
    const key = periodKey(year, month);
    if (today() <= to)
      throw new Error("هذا الشهر لم ينته بعد. يُقفل ابتداءً من أول الشهر الموالي.");

    const [months, waiting] = await Promise.all([
      db.rpc("open_months", { p_owner: owner, p_to: to }),
      db
        .from("g50_declarations")
        .select("period_year,period_month")
        .eq("user_id", owner)
        .eq("approval_status", "requested"),
    ]);
    if (months.error) dbFail(months.error.message);
    if (waiting.error) dbFail(waiting.error.message);
    if ((waiting.data ?? []).some((g) => periodKey(g.period_year, g.period_month) <= key)) {
      throw new Error("تصريح G50 ينتظر موافقة صاحب المؤسسة. يُقفل الشهر بعد جوابه.");
    }

    const stock = stockEntry(await totalsOf(db, owner, null, to), {
      goods: data.stockGoods,
      materials: data.stockMaterials,
    });
    await writeSourceEntry(
      db,
      owner,
      "stock",
      key,
      null,
      stock.length
        ? {
            entry_date: to,
            reference: `INV-${key}`,
            description: `Inventaire du ${to}`,
            lines: stock,
          }
        : null,
    );
    const totals = await totalsOf(db, owner, null, to);
    const sums = {
      debit: roundDzd(totals.reduce((s, t) => s + t.debit, 0)),
      credit: roundDzd(totals.reduce((s, t) => s + t.credit, 0)),
    };
    const keys = new Set(
      (months.data ?? []).map((m) => periodKey(m.period_year, m.period_month)).concat(key),
    );
    const { error } = await db.from("month_closings").insert(
      // In order: the seal of a month holds the one before it.
      [...keys].sort().map((k) => {
        const [y, m] = k.split("-").map(Number);
        const last = k === key;
        return {
          user_id: owner,
          period_year: y,
          period_month: m,
          stock_goods: last ? data.stockGoods : 0,
          stock_materials: last ? data.stockMaterials : 0,
          totals: (last ? sums : {}) as Json,
          closed_by: context.userId,
        };
      }),
    );
    if (error) {
      if (error.code === "23505") throw new Error("هذا الشهر مقفل من قبل");
      dbFail(error.message);
    }
    return { closed: [...keys].sort() };
  });

/** Opens the last closed month again: only the owner of the file, from the last one back. */
export const reopenMonth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(monthInput)
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    if (owner !== context.userId) throw new Error("صاحب المؤسسة وحده يعيد فتح شهر مقفل.");
    const { data: last, error } = await db
      .from("month_closings")
      .select("id,period_year,period_month")
      .eq("user_id", owner)
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) dbFail(error.message);
    const key = periodKey(data.year, data.month);
    if (!last || periodKey(last.period_year, last.period_month) !== key) {
      throw new Error("أعد فتح آخر شهر مقفل أولاً، ثم الذي قبله.");
    }
    const { error: gone } = await db.from("month_closings").delete().eq("id", last.id);
    if (gone) dbFail(gone.message);
    // The stock is counted again at the next closing.
    await writeSourceEntry(db, owner, "stock", key, null, null);
    return { ok: true };
  });

// Accounts and hand-written entries ---------------------------------------------------

export const addAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        code: z.string().regex(/^[1-7]\d{1,9}$/),
        label: z.string().trim().min(2).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { error } = await context.supabase.from("scf_accounts").insert({
      user_id: owner,
      code: data.code,
      label: data.label,
      class_num: Number(data.code[0]),
      is_system: false,
    });
    if (error?.code === "23505") throw new Error("هذا الحساب موجود في مدونتك");
    if (error) dbFail(error.message);
    return { ok: true };
  });

/** Only an entry written by hand: the others follow their invoice, payslip or return. */
export const deleteJournalEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...OWNER, id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { data: row, error } = await context.supabase
      .from("scf_journal_entries")
      .delete()
      .eq("id", data.id)
      .eq("user_id", owner)
      .is("source_key", null)
      .select("id")
      .maybeSingle();
    if (error) dbFail(error.message);
    if (!row) throw new Error("هذا القيد يتبع فاتورة أو كشفاً أو تصريحاً. غيّر الأصل ويتغيّر معه.");
    return { ok: true };
  });
