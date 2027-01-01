/**
 * Keeps the automatic journal entries in step with their sources: each invoice,
 * each month of payslips and each validated G50 has at most one entry, replaced
 * atomically by the database function `replace_source_entry`.
 * Server-side only: called from server function handlers and the demo seed.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { G50Result, InvoiceTotals } from "@/lib/tax/calculations";
import type { InvoiceNature } from "@/lib/tax/constants";
import { dbFail } from "@/lib/tax/db-error";
import type { PaymentMethod } from "@/lib/tax/invoicing";
import {
  buildG50SettlementEntry,
  buildInvoiceEntry,
  buildPaymentEntry,
  buildPayrollMonthEntry,
  periodKey,
  type BuiltEntry,
} from "@/lib/tax/journal";

type Db = SupabaseClient<Database>;
type SourceType = "invoice" | "payroll" | "g50" | "payment" | "stock" | "assets";

export async function writeSourceEntry(
  db: Db,
  owner: string,
  type: SourceType,
  key: string,
  sourceId: string | null,
  built: BuiltEntry | null,
) {
  const { error } = await db.rpc("replace_source_entry", {
    p_owner: owner,
    p_source_type: type,
    p_source_key: key,
    p_source_id: sourceId as string,
    p_entry: (built ? { ...built, lines: undefined } : {}) as Json,
    p_lines: (built?.lines ?? []) as Json,
  });
  if (error) dbFail(error.message);
}

type InvoiceRow = {
  id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  nature?: string | null;
  credit_of?: string | null;
  seller_name: string;
  buyer_name: string;
  totals: unknown;
};

export async function syncInvoiceEntry(db: Db, owner: string, inv: InvoiceRow) {
  const type = inv.invoice_type === "purchase" ? "purchase" : "sale";
  const built = buildInvoiceEntry({
    invoice_number: inv.invoice_number,
    invoice_date: inv.invoice_date,
    invoice_type: type,
    nature: (inv.nature ?? "goods") as InvoiceNature,
    counterparty: type === "sale" ? inv.buyer_name : inv.seller_name,
    totals: inv.totals as InvoiceTotals,
    credit: Boolean(inv.credit_of),
  });
  await writeSourceEntry(db, owner, "invoice", inv.id, inv.id, built);
}

export async function removeInvoiceEntry(db: Db, owner: string, invoiceId: string) {
  await writeSourceEntry(db, owner, "invoice", invoiceId, invoiceId, null);
}

type PaymentRow = { id: string; paid_on: string; amount_dzd: number; method: string };

/** The entry of one payment. The database removes it with the payment. */
export async function syncPaymentEntry(
  db: Db,
  owner: string,
  payment: PaymentRow,
  inv: Pick<
    InvoiceRow,
    "invoice_number" | "invoice_type" | "nature" | "seller_name" | "buyer_name"
  >,
) {
  const type = inv.invoice_type === "purchase" ? "purchase" : "sale";
  const built = buildPaymentEntry({
    paid_on: payment.paid_on,
    amount: Number(payment.amount_dzd),
    method: payment.method as PaymentMethod,
    invoice_type: type,
    invoice_number: inv.invoice_number,
    nature: inv.nature ?? undefined,
    counterparty: type === "sale" ? inv.buyer_name : inv.seller_name,
  });
  await writeSourceEntry(db, owner, "payment", payment.id, payment.id, built);
}

/** An invoice that changes name or kind changes the entries of its payments too. */
export async function syncPaymentsOf(db: Db, owner: string, inv: InvoiceRow) {
  const { data, error } = await db
    .from("invoice_payments")
    .select("id, paid_on, amount_dzd, method")
    .eq("user_id", owner)
    .eq("invoice_id", inv.id);
  if (error) dbFail(error.message);
  for (const p of data ?? []) await syncPaymentEntry(db, owner, p, inv);
}

/** Rewrites (or removes, when no slip is left) the payroll entry of one month. */
export async function syncPayrollMonth(db: Db, owner: string, year: number, month: number) {
  const { data: slips, error } = await db
    .from("payroll_slips")
    .select("gross_salary, cnas_employee, cnas_employer, irg, net_salary")
    .eq("user_id", owner)
    .eq("period_year", year)
    .eq("period_month", month);
  if (error) dbFail(error.message);
  const built = buildPayrollMonthEntry(year, month, slips ?? []);
  await writeSourceEntry(db, owner, "payroll", periodKey(year, month), null, built);
}

type G50Row = {
  id: string;
  period_year: number;
  period_month: number;
  status: string;
  computed_data: unknown;
};

/** A validated G50 has its TVA settlement entry; any other status has none. */
export async function syncG50Entry(db: Db, owner: string, row: G50Row) {
  const tva = (row.computed_data as G50Result | null)?.tva;
  const built =
    row.status === "validated" && tva
      ? buildG50SettlementEntry(row.period_year, row.period_month, {
          // Declarations saved before phase 2b may lack some of these amounts.
          lines: [],
          collectee: Number(tva.collectee) || 0,
          deductible: Number(tva.deductible) || 0,
          creditCarried: Number(tva.creditCarried) || 0,
          creditToCarry: Number(tva.creditToCarry) || 0,
          net: Math.max(0, Number(tva.net) || 0),
        })
      : null;
  await writeSourceEntry(
    db,
    owner,
    "g50",
    periodKey(row.period_year, row.period_month),
    row.id,
    built,
  );
}

/**
 * Writes the entries of everything saved so far (data entered before phase 2b).
 * A closed month is left as it was closed.
 */
export async function syncAllEntries(db: Db, owner: string) {
  const [inv, slips, g50, paid, closed] = await Promise.all([
    db
      .from("tax_invoices")
      .select(
        "id, invoice_number, invoice_date, invoice_type, nature, credit_of, seller_name, buyer_name, totals",
      )
      .eq("user_id", owner)
      .limit(1000),
    db.from("payroll_slips").select("period_year, period_month").eq("user_id", owner).limit(1000),
    db
      .from("g50_declarations")
      .select("id, period_year, period_month, status, computed_data")
      .eq("user_id", owner),
    db
      .from("invoice_payments")
      .select("id, paid_on, amount_dzd, method, invoice_id")
      .eq("user_id", owner)
      .limit(1000),
    db.from("month_closings").select("period_year, period_month").eq("user_id", owner),
  ]);
  for (const r of [inv, slips, g50, paid, closed]) if (r.error) dbFail(r.error.message);
  const shut = new Set((closed.data ?? []).map((c) => periodKey(c.period_year, c.period_month)));
  const openDay = (day: string) => !shut.has(day.slice(0, 7));

  const invoices = (inv.data ?? []).filter((i) => openDay(i.invoice_date));
  for (const row of invoices) await syncInvoiceEntry(db, owner, row);
  for (const p of (paid.data ?? []).filter((x) => openDay(x.paid_on))) {
    const row = inv.data?.find((i) => i.id === p.invoice_id);
    if (row) await syncPaymentEntry(db, owner, p, row);
  }
  const months = new Set((slips.data ?? []).map((s) => periodKey(s.period_year, s.period_month)));
  const openMonths = [...months].filter((m) => !shut.has(m));
  for (const m of openMonths) {
    const [y, mo] = m.split("-").map(Number);
    await syncPayrollMonth(db, owner, y, mo);
  }
  const declarations = (g50.data ?? []).filter(
    (d) => !shut.has(periodKey(d.period_year, d.period_month)),
  );
  for (const row of declarations) await syncG50Entry(db, owner, row);
  return {
    invoices: invoices.length,
    payrollMonths: openMonths.length,
    declarations: declarations.filter((d) => d.status === "validated").length,
  };
}
