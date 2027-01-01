import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { writeSourceEntry } from "@/lib/journal-sync";
import { resolveOwner } from "@/lib/tax.functions";
import type { InvoiceTotals } from "@/lib/tax/calculations";
import { natureOf } from "@/lib/tax/constants";
import { dbFail } from "@/lib/tax/db-error";
import { ASSET_ACCOUNTS, depreciationEntry, type AssetAccount } from "@/lib/tax/depreciation";

const OWNER = { ownerId: z.string().uuid().optional() };
const YEAR = { year: z.number().int().min(2000).max(2100) };
const COLUMNS = "id,name,account,in_service,cost_dzd,years,out_on,invoice_id";

/** The register, the purchases that belong in it, and the entry of the year if it is written. */
export const readAssets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...OWNER, ...YEAR }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const [assets, bought, entry, closed] = await Promise.all([
      db.from("company_assets").select(COLUMNS).eq("user_id", owner).order("in_service"),
      db
        .from("tax_invoices")
        .select("id,invoice_number,invoice_date,nature,seller_name,lines,totals")
        .eq("user_id", owner)
        .eq("invoice_type", "purchase")
        .is("credit_of", null)
        .in("nature", ["equipment", "assets"])
        .order("invoice_date", { ascending: false })
        .limit(200),
      db
        .from("scf_journal_entries")
        .select("scf_journal_lines(account_code,debit)")
        .eq("user_id", owner)
        .eq("source_type", "assets")
        .eq("source_key", String(data.year))
        .maybeSingle(),
      db
        .from("month_closings")
        .select("id", { count: "exact", head: true })
        .eq("user_id", owner)
        .eq("period_year", data.year)
        .eq("period_month", 12),
    ]);
    for (const r of [assets, bought, entry, closed]) if (r.error) dbFail(r.error.message);
    const listed = new Set((assets.data ?? []).map((a) => a.invoice_id));
    return {
      assets: (assets.data ?? []).map((a) => ({
        ...a,
        cost_dzd: Number(a.cost_dzd),
        years: a.years === null ? null : Number(a.years),
      })),
      missing: (bought.data ?? [])
        .filter((i) => !listed.has(i.id))
        .map((i) => {
          const totals = i.totals as unknown as InvoiceTotals | null;
          const lines = (i.lines ?? []) as { description?: string }[];
          return {
            invoiceId: i.id,
            number: i.invoice_number,
            date: i.invoice_date,
            name: lines[0]?.description || i.seller_name,
            account: natureOf("purchase", i.nature).account as AssetAccount,
            cost: Number(totals?.totalHt ?? 0) + (totals?.vatLost ? Number(totals.totalTva) : 0),
          };
        }),
      booked: entry.data
        ? Number(entry.data.scf_journal_lines.find((l) => l.account_code === "681")?.debit ?? 0)
        : null,
      closed: (closed.count ?? 0) > 0,
    };
  });
export type AssetsPage = Awaited<ReturnType<typeof readAssets>>;

const day = z.string().date();
export const saveAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        id: z.string().uuid().optional(),
        name: z.string().trim().min(2).max(200),
        account: z.enum(Object.keys(ASSET_ACCOUNTS) as [AssetAccount, ...AssetAccount[]]),
        in_service: day,
        cost_dzd: z.number().positive().max(1e13),
        years: z.number().min(1).max(50).nullable(),
        out_on: day.nullable(),
        invoice_id: z.string().uuid().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { ownerId: _ownerId, id, ...fields } = data;
    if (fields.out_on && fields.out_on < fields.in_service) {
      throw new Error("تاريخ الخروج قبل تاريخ الاستعمال. صحّح أحدهما.");
    }
    const row = {
      ...fields,
      user_id: owner,
      years: fields.account === "211" ? null : (fields.years ?? 5),
    };
    const { error } = id
      ? await context.supabase.from("company_assets").update(row).eq("id", id).eq("user_id", owner)
      : await context.supabase.from("company_assets").insert(row);
    if (error) dbFail(error.message);
    return { ok: true };
  });

export const deleteAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...OWNER, id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    const { error } = await context.supabase
      .from("company_assets")
      .delete()
      .eq("id", data.id)
      .eq("user_id", owner);
    if (error) dbFail(error.message);
    return { ok: true };
  });

/** Writes, or writes again, the depreciation of a year on its 31 December. */
export const bookDepreciation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...OWNER, ...YEAR }).parse(d))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const { data: assets, error } = await db
      .from("company_assets")
      .select(COLUMNS)
      .eq("user_id", owner);
    if (error) dbFail(error.message);
    const entry = depreciationEntry(
      (assets ?? []).map((a) => ({
        ...a,
        cost_dzd: Number(a.cost_dzd),
        years: a.years === null ? null : Number(a.years),
      })),
      data.year,
    );
    await writeSourceEntry(db, owner, "assets", String(data.year), null, entry);
    return { amount: entry?.lines[0].debit ?? 0 };
  });
