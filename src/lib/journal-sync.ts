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
import {
  buildG50SettlementEntry,
  buildInvoiceEntry,
  buildPayrollMonthEntry,
  periodKey,
  type BuiltEntry,
} from "@/lib/tax/journal";

type Db = SupabaseClient<Database>;
type SourceType = "invoice" | "payroll" | "g50";

async function writeSourceEntry(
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
  if (error) throw new Error(error.message);
}

type InvoiceRow = {
  id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  nature?: string | null;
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
  });
  await writeSourceEntry(db, owner, "invoice", inv.id, inv.id, built);
}

export async function removeInvoiceEntry(db: Db, owner: string, invoiceId: string) {
  await writeSourceEntry(db, owner, "invoice", invoiceId, invoiceId, null);
}

/** Rewrites (or removes, when no slip is left) the payroll entry of one month. */
export async function syncPayrollMonth(db: Db, owner: string, year: number, month: number) {
  const { data: slips, error } = await db
    .from("payroll_slips")
    .select("gross_salary, cnas_employee, cnas_employer, irg, net_salary")
    .eq("user_id", owner)
    .eq("period_year", year)
    .eq("period_month", month);
  if (error) throw new Error(error.message);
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

/** Writes the entries of everything saved so far (data entered before phase 2b). */
export async function syncAllEntries(db: Db, owner: string) {
  const [inv, slips, g50] = await Promise.all([
    db
      .from("tax_invoices")
      .select(
        "id, invoice_number, invoice_date, invoice_type, nature, seller_name, buyer_name, totals",
      )
      .eq("user_id", owner)
      .limit(2000),
    db.from("payroll_slips").select("period_year, period_month").eq("user_id", owner).limit(5000),
    db
      .from("g50_declarations")
      .select("id, period_year, period_month, status, computed_data")
      .eq("user_id", owner),
  ]);
  for (const r of [inv, slips, g50]) if (r.error) throw new Error(r.error.message);
  for (const row of inv.data ?? []) await syncInvoiceEntry(db, owner, row);
  const months = new Set((slips.data ?? []).map((s) => `${s.period_year}-${s.period_month}`));
  for (const m of months) {
    const [y, mo] = m.split("-").map(Number);
    await syncPayrollMonth(db, owner, y, mo);
  }
  for (const row of g50.data ?? []) await syncG50Entry(db, owner, row);
  return {
    invoices: inv.data?.length ?? 0,
    payrollMonths: months.size,
    declarations: (g50.data ?? []).filter((d) => d.status === "validated").length,
  };
}
