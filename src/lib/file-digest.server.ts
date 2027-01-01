import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { allRows } from "@/lib/all-rows";
import { totalsOf } from "@/lib/books.functions";
import { COMPANY_TAX_COLUMNS } from "@/lib/company-tax";
import { algiersToday, readCalendars } from "@/lib/deadlines.functions";
import { digestOf, type FileDigest } from "@/lib/file-digest";
import { dbFail } from "@/lib/tax/db-error";
import { agendaOf } from "@/lib/tax/deadlines";
import { balanceSheet, incomeStatement } from "@/lib/tax/statements";

/** The totals of a file, read with the rights of the caller. */
export async function readFileDigest(
  db: SupabaseClient<Database>,
  owner: string,
): Promise<FileDigest> {
  const today = algiersToday();
  const year = Number(today.slice(0, 4));
  // Two years of invoices: what is still unpaid after that is a matter for a lawyer.
  const [company, invoices, payments, slips, rows, calendars] = await Promise.all([
    db.from("companies").select(COMPANY_TAX_COLUMNS).eq("user_id", owner).maybeSingle(),
    allRows((from, to) =>
      db
        .from("tax_invoices")
        .select(
          "id,invoice_type,invoice_date,due_date,nature,credit_of,seller_name,buyer_name,totals",
        )
        .eq("user_id", owner)
        .gte("invoice_date", `${year - 2}-01-01`)
        .lte("invoice_date", today)
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      db
        .from("invoice_payments")
        .select("invoice_id,amount_dzd")
        .eq("user_id", owner)
        .order("id")
        .range(from, to),
    ),
    db
      .from("payroll_slips")
      .select("period_year,period_month,gross_salary,cnas_employer")
      .eq("user_id", owner)
      .gte("period_year", year - 1),
    totalsOf(db, owner, null, today),
    readCalendars(db, [owner]),
  ]);
  if (company.error) dbFail(company.error.message);
  if (slips.error) dbFail(slips.error.message);
  const yearAgo = `${year - 1}${today.slice(4, 7)}`;
  const thisYear = rows.length ? await totalsOf(db, owner, `${year}-01-01`, today) : [];
  const result = incomeStatement(thisYear);
  const cash = balanceSheet(rows).assets.find((a) => a.key === "cash")?.amount ?? 0;
  const overdraft = balanceSheet(rows).sources.find((a) => a.key === "overdraft")?.amount ?? 0;
  return digestOf({
    today,
    company: company.data,
    invoices,
    payments,
    slips: (slips.data ?? []).filter(
      (s) => `${s.period_year}-${String(s.period_month).padStart(2, "0")}` > yearAgo,
    ),
    books: rows.length
      ? { net: result.net, cash: cash - overdraft, pending: result.pendingPurchases }
      : null,
    deadlines: calendars
      .flatMap((c) => agendaOf(c, today, 45).items)
      .filter((d) => d.state !== "done")
      .slice(0, 8)
      .map(({ title, vars, due, state }) => ({ title, vars, due, late: state === "late" })),
  });
}
