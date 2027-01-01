import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { allRows } from "@/lib/all-rows";
import { readCompanyTax } from "@/lib/company-tax";
import { resolveOwner } from "@/lib/tax.functions";
import {
  g50Deadline,
  g50Span,
  roundDzd,
  signOf,
  type G50Input,
  type InvoiceTotals,
} from "@/lib/tax/calculations";
import { dbFail } from "@/lib/tax/db-error";
import type { ReviewFacts, ReviewInvoice } from "@/lib/tax/g50-review";
import { monthEnd, periodKey } from "@/lib/tax/journal";

const COLUMNS =
  "id,credit_of,invoice_number,invoice_type,invoice_date,created_at,payment_method,seller_name,seller_nif,seller_rc,seller_address,buyer_name,buyer_nif,buyer_rc,buyer_address,totals";
const today = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

/** What the review of a return needs, read with the rights of the caller. */
export const getG50Review = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { year: number; month: number; ownerId?: string }) =>
    z
      .object({
        year: z.number().int().min(2000).max(2100),
        month: z.number().int().min(1).max(12),
        ownerId: z.string().uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data: { year, month, ownerId }, context }): Promise<ReviewFacts> => {
    const db = context.supabase;
    const owner = await resolveOwner(context, ownerId);
    const tax = await readCompanyTax(db, owner);
    const { first, last, previous } = g50Span(year, month, tax.quarterly);
    const from = `${periodKey(year, first)}-01`;
    const to = monthEnd(year, last);
    const yearBefore = `${periodKey(year - 1, first)}-01`;
    const [card, rows, slips, returns] = await Promise.all([
      db.from("companies").select("nif,employees_count").eq("user_id", owner).maybeSingle(),
      allRows((a, b) =>
        db
          .from("tax_invoices")
          .select(COLUMNS)
          .eq("user_id", owner)
          .gte("invoice_date", yearBefore)
          .lte("invoice_date", to)
          .order("invoice_date")
          .order("id")
          .range(a, b),
      ),
      db
        .from("payroll_slips")
        .select("id", { count: "exact", head: true })
        .eq("user_id", owner)
        .eq("period_year", year)
        .gte("period_month", first)
        .lte("period_month", last),
      db
        .from("g50_declarations")
        .select("period_year,period_month,updated_at,input_data")
        .eq("user_id", owner)
        .gte("period_year", year - 1),
    ]);
    for (const r of [card, slips, returns]) if (r.error) dbFail(r.error.message);

    const invoices = rows.map((i): ReviewInvoice & { id: string; createdAt: string } => {
      const buy = i.invoice_type === "purchase";
      const t = i.totals as unknown as InvoiceTotals | null;
      return {
        id: i.id,
        createdAt: i.created_at,
        number: i.invoice_number,
        type: buy ? "purchase" : "sale",
        date: i.invoice_date,
        party: buy ? i.seller_name : i.buyer_name,
        nif: buy ? i.seller_nif : i.buyer_nif,
        rc: buy ? i.seller_rc : i.buyer_rc,
        address: buy ? i.seller_address : i.buyer_address,
        method: i.payment_method,
        ht: signOf(i) * Number(t?.totalHt ?? 0),
        tva: signOf(i) * Number(t?.totalTva ?? 0),
        ttc: signOf(i) * Number(t?.totalTtc ?? 0),
        exempt: roundDzd(
          (t?.lines ?? [])
            .filter((l) => l.tvaRateKey === "exempt")
            .reduce((s, l) => s + Number(l.ht), 0),
        ),
        vatLost: Boolean(t?.vatLost),
      };
    });
    const inPeriod = (i: { date: string }) => i.date >= from;
    const old = invoices.filter((i) => !inPeriod(i));

    // The three periods before this one: months, or quarters in the simplified regime.
    const size = tax.quarterly ? 3 : 1;
    const back = (n: number) => {
      const start = new Date(Date.UTC(year, first - 1 - n * size, 1)).toISOString().slice(0, 7);
      const end = new Date(Date.UTC(year, first - 1 - (n - 1) * size, 0))
        .toISOString()
        .slice(0, 10);
      return old.filter((i) => i.date >= `${start}-01` && i.date <= end);
    };
    const filed = new Map(
      (returns.data ?? []).map((r) => {
        const lines = (r.input_data as unknown as G50Input | null)?.tvaLines ?? [];
        return [
          periodKey(r.period_year, r.period_month),
          {
            savedAt: r.updated_at,
            // Returns saved before the lines kept their invoices only have their date.
            listed: lines.some((l) => l.source === "invoices" && l.invoiceIds),
            ids: lines.flatMap((l) => l.invoiceIds ?? []),
          },
        ] as const;
      }),
    );
    const counted = new Set([...filed.values()].flatMap((r) => r.ids));
    const totalsOf = new Map(rows.map((i) => [i.id, i.totals as unknown as InvoiceTotals | null]));
    const returnOf = (date: string) => {
      const [y, m] = date.split("-").map(Number);
      return filed.get(periodKey(y, tax.quarterly ? Math.ceil(m / 3) * 3 : m));
    };
    const omitted = tax.vat
      ? old.filter((i) => {
          if (i.type !== "purchase" || i.vatLost || i.tva <= 0 || counted.has(i.id)) return false;
          const its = returnOf(i.date);
          return Boolean(its && (its.listed || i.createdAt > its.savedAt));
        })
      : [];
    return {
      vat: tax.vat,
      card: {
        nif: Boolean(card.data?.nif?.trim()),
        workers: card.data?.employees_count ?? 0,
      },
      invoices: invoices
        .filter(inPeriod)
        .map(({ id: _id, createdAt: _createdAt, ...invoice }) => invoice),
      earlier: old
        .filter((i) => i.type === "purchase")
        .map((i) => ({ number: i.number, party: i.party })),
      saleNumbers: invoices
        .filter((i) => i.type === "sale" && i.date >= `${year}-01-01`)
        .map((i) => i.number),
      slips: slips.count ?? 0,
      before: [1, 2, 3].map((n) =>
        roundDzd(
          back(n)
            .filter((i) => i.type === "sale")
            .reduce((s, i) => s + i.tva, 0),
        ),
      ),
      previous: {
        saved: filed.has(periodKey(previous.year, previous.month)),
        invoices: back(1).length,
      },
      omitted: omitted.map((i) => ({
        id: i.id,
        number: i.number,
        party: i.party,
        bases: (totalsOf.get(i.id)?.lines ?? []).map((l) => ({
          rateKey: l.tvaRateKey,
          ht: Number(l.ht),
        })),
      })),
      due: g50Deadline(year, last),
      today: today(),
    };
  });
