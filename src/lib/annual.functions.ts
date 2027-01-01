import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { allRows } from "@/lib/all-rows";
import { totalsOf } from "@/lib/books.functions";
import { readCompanyTax } from "@/lib/company-tax";
import { resolveOwner } from "@/lib/tax.functions";
import { roundDzd, signOf, type InvoiceTotals } from "@/lib/tax/calculations";
import { dbFail } from "@/lib/tax/db-error";
import { depreciationEntry } from "@/lib/tax/depreciation";
import { incomeStatement } from "@/lib/tax/statements";

const YearSchema = z.object({
  ownerId: z.string().uuid().optional(),
  year: z.number().int().min(2000).max(2100),
});

/** What the books say about a year, to start the annual return from. */
export const readYearResult = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof YearSchema>) => YearSchema.parse(d))
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const [tax, rows, assets, booked] = await Promise.all([
      readCompanyTax(context.supabase, owner),
      totalsOf(context.supabase, owner, `${data.year}-01-01`, `${data.year}-12-31`),
      context.supabase
        .from("company_assets")
        .select("account,in_service,cost_dzd,years,out_on")
        .eq("user_id", owner),
      context.supabase
        .from("scf_journal_entries")
        .select("id", { count: "exact", head: true })
        .eq("user_id", owner)
        .eq("source_type", "assets")
        .eq("source_key", String(data.year)),
    ]);
    if (assets.error) dbFail(assets.error.message);
    if (booked.error) dbFail(booked.error.message);
    const wear = depreciationEntry(
      (assets.data ?? []).map((a) => ({
        ...a,
        cost_dzd: Number(a.cost_dzd),
        years: a.years === null ? null : Number(a.years),
      })),
      data.year,
    );
    const s = incomeStatement(rows);
    const incomeTax = roundDzd(
      rows
        .filter((r) => r.account_code.startsWith("69"))
        .reduce((sum, r) => sum + r.debit - r.credit, 0),
    );
    return {
      tax,
      hasBooks: rows.length > 0,
      /** Before the tax on profit, which is what is being worked out. */
      result: roundDzd(s.net + incomeTax),
      pendingPurchases: s.pendingPurchases,
      /** Depreciation of the year that is not in the books yet. */
      pendingWear: wear && !booked.count ? wear.lines[0].debit : 0,
    };
  });

type InvoiceRow = {
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  nature: string;
  credit_of: string | null;
  seller_name: string;
  buyer_name: string;
  payment_method: string | null;
  totals: unknown;
};

const invoicesOf = (db: SupabaseClient<Database>, owner: string, year: number) =>
  allRows<InvoiceRow>((from, to) =>
    db
      .from("tax_invoices")
      .select(
        "invoice_number,invoice_date,invoice_type,nature,credit_of,seller_name,buyer_name,payment_method,totals",
      )
      .eq("user_id", owner)
      .gte("invoice_date", `${year}-01-01`)
      .lte("invoice_date", `${year}-12-31`)
      .order("invoice_date")
      .order("id")
      .range(from, to),
  );

/** The flat-rate year: what was typed, and what the invoices add up to. */
export const readIfuYear = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: z.input<typeof YearSchema>) => YearSchema.parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const [tax, saved, invoices] = await Promise.all([
      readCompanyTax(db, owner),
      db.from("ifu_years").select("*").eq("user_id", owner).eq("year", data.year).maybeSingle(),
      invoicesOf(db, owner, data.year),
    ]);
    if (saved.error) dbFail(saved.error.message);
    const rows = invoices.map((i) => {
      const totals = i.totals as InvoiceTotals | null;
      const sale = i.invoice_type !== "purchase";
      return {
        date: i.invoice_date,
        number: i.invoice_number,
        sale,
        party: sale ? i.buyer_name : i.seller_name,
        service: i.nature === "services",
        method: i.payment_method,
        // A flat-rate company buys with tax and sells without.
        amount: signOf(i) * Number((sale ? totals?.totalHt : totals?.totalTtc) ?? 0),
      };
    });
    const sales = (service: boolean) =>
      roundDzd(
        rows.filter((r) => r.sale && r.service === service).reduce((s, r) => s + r.amount, 0),
      );
    const s = saved.data;
    return {
      tax,
      typed: {
        goodsExpected: Number(s?.goods_expected ?? 0),
        servicesExpected: Number(s?.services_expected ?? 0),
        goodsMade: s?.goods_made == null ? null : Number(s.goods_made),
        servicesMade: s?.services_made == null ? null : Number(s.services_made),
      },
      invoiced: { goods: sales(false), services: sales(true) },
      rows,
    };
  });
export type IfuYear = Awaited<ReturnType<typeof readIfuYear>>;

const amount = z.number().min(0).max(1e12);
export const saveIfuYear = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    YearSchema.extend({
      goodsExpected: amount,
      servicesExpected: amount,
      goodsMade: amount.nullable(),
      servicesMade: amount.nullable(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { error } = await context.supabase.from("ifu_years").upsert(
      {
        user_id: owner,
        year: data.year,
        goods_expected: data.goodsExpected,
        services_expected: data.servicesExpected,
        goods_made: data.goodsMade,
        services_made: data.servicesMade,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,year" },
    );
    if (error) dbFail(error.message);
    return { ok: true };
  });
