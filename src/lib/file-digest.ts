import { num } from "@/lib/dz";
import { roundDzd, signOf, toPay, type InvoiceTotals } from "@/lib/tax/calculations";
import { natureOf } from "@/lib/tax/constants";
import { FORM_NAMES, REGIME_NAMES, type LegalForm, type TaxRegime } from "@/lib/tax/deadlines";
import { paymentState } from "@/lib/tax/invoicing";

/**
 * The figures of a company's file, for a question asked to the assistant: totals
 * only. The names, numbers and addresses of customers, suppliers and workers are read
 * to add up, and stay out of what leaves.
 */

export type DigestRow = {
  id: string;
  invoice_type: string;
  invoice_date: string;
  due_date: string | null;
  nature: string;
  credit_of?: string | null;
  seller_name: string;
  buyer_name: string;
  totals: unknown;
};
export type DigestInput = {
  today: string;
  company: {
    legal_form: string | null;
    tax_regime: string | null;
    employees_count: number | null;
    capital_dzd: number | null;
  } | null;
  /** The last twelve months, and the unpaid ones before. */
  invoices: DigestRow[];
  payments: { invoice_id: string; amount_dzd: number }[];
  slips: {
    period_year: number;
    period_month: number;
    gross_salary: number;
    cnas_employer: number;
  }[];
  /** Result since 1 January and cash in the books; null without books. */
  books: Books | null;
  deadlines: { title: string; vars?: Record<string, string>; due: string; late: boolean }[];
};

/** `pending`: goods bought whose cost enters the result when the month is closed. */
type Books = { net: number; cash: number; pending: number };
type Money = { sales: number; purchases: number; collected: number; deducted: number };
type Debt = { left: number; count: number; late: number; lateCount: number };
export type FileDigest = {
  today: string;
  form: LegalForm | null;
  regime: TaxRegime | null;
  workers: number | null;
  capital: number | null;
  months: ({ month: string } & Money)[];
  kinds: { name: string; ht: number }[];
  customers: Debt;
  suppliers: Debt;
  /** Part of the biggest customer in the sales of the last twelve months, in percent. */
  biggest: number | null;
  wages: { months: number; gross: number; employer: number };
  books: Books | null;
  deadlines: DigestInput["deadlines"];
};

export function digestOf(input: DigestInput): FileDigest {
  const { today } = input;
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4, 7)}`;
  const months = new Map<string, Money>();
  const kinds = new Map<string, number>();
  const byCustomer = new Map<string, number>();
  const paid = new Map<string, number>();
  for (const p of input.payments) {
    paid.set(p.invoice_id, (paid.get(p.invoice_id) ?? 0) + Number(p.amount_dzd));
  }
  for (const i of input.invoices) {
    if (i.credit_of) {
      const t = toPay(i.totals as InvoiceTotals | null);
      paid.set(i.credit_of, (paid.get(i.credit_of) ?? 0) + t);
    }
  }
  const debt = (): Debt => ({ left: 0, count: 0, late: 0, lateCount: 0 });
  const customers = debt();
  const suppliers = debt();
  for (const i of input.invoices) {
    const t = i.totals as InvoiceTotals | null;
    const sale = i.invoice_type !== "purchase";
    const ht = signOf(i) * Number(t?.totalHt ?? 0);
    const tva = signOf(i) * Number(t?.totalTva ?? 0);
    const total = i.credit_of ? 0 : toPay(t);
    const s = paymentState({ total, due: i.due_date }, paid.get(i.id) ?? 0, today);
    if (s.left > 0) {
      const side = sale ? customers : suppliers;
      side.left = roundDzd(side.left + s.left);
      side.count++;
      if (s.state === "late") {
        side.late = roundDzd(side.late + s.left);
        side.lateCount++;
      }
    }
    const month = i.invoice_date.slice(0, 7);
    if (month <= yearAgo) continue;
    const m = months.get(month) ?? { sales: 0, purchases: 0, collected: 0, deducted: 0 };
    if (sale) {
      m.sales = roundDzd(m.sales + ht);
      m.collected = roundDzd(m.collected + tva);
      byCustomer.set(i.buyer_name, (byCustomer.get(i.buyer_name) ?? 0) + ht);
    } else {
      m.purchases = roundDzd(m.purchases + ht);
      if (!t?.vatLost) m.deducted = roundDzd(m.deducted + tva);
      const { name } = natureOf("purchase", i.nature);
      kinds.set(name, roundDzd((kinds.get(name) ?? 0) + ht));
    }
    months.set(month, m);
  }
  const sold = [...byCustomer.values()].reduce((a, b) => a + b, 0);
  return {
    today,
    form: (input.company?.legal_form as LegalForm | null) ?? null,
    regime: (input.company?.tax_regime as TaxRegime | null) ?? null,
    workers: input.company?.employees_count ?? null,
    capital: input.company?.capital_dzd ?? null,
    months: [...months]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, m]) => ({ month, ...m })),
    kinds: [...kinds].sort((a, b) => b[1] - a[1]).map(([name, ht]) => ({ name, ht })),
    customers,
    suppliers,
    biggest: sold > 0 ? Math.round((Math.max(...byCustomer.values()) / sold) * 100) : null,
    wages: {
      months: new Set(input.slips.map((s) => `${s.period_year}-${s.period_month}`)).size,
      gross: roundDzd(input.slips.reduce((s, x) => s + Number(x.gross_salary), 0)),
      employer: roundDzd(input.slips.reduce((s, x) => s + Number(x.cnas_employer), 0)),
    },
    books: input.books,
    deadlines: input.deadlines,
  };
}

/** Fills an Arabic sentence; on the page, `tr` also puts it in the reader's language. */
export type Say = (text: string, vars?: Record<string, string | number>) => string;
export const inArabic: Say = (text, vars = {}) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ""));

export const isEmptyDigest = (d: FileDigest) => !d.months.length && !d.wages.months && !d.books;

/** The lines sent with the question, and shown to the member before. */
export function digestLines(d: FileDigest, say: Say = inArabic): string[] {
  const n = (x: number) => num(Math.round(x));
  const owed = (text: string, late: string, x: Debt) =>
    say(text, { v0: n(x.left), v1: x.count }) +
    (x.lateCount ? ` ${say(late, { v0: n(x.late), v1: x.lateCount })}` : "");
  const out = [say("تاريخ الأرقام: {{v0}}. المبالغ بالدينار، دون الرسم.", { v0: d.today })];
  if (d.form) out.push(say("الشكل القانوني: {{v0}}", { v0: say(FORM_NAMES[d.form]) }));
  if (d.regime) out.push(say("النظام الجبائي: {{v0}}", { v0: say(REGIME_NAMES[d.regime]) }));
  if (d.workers !== null) out.push(say("عدد العمال: {{v0}}", { v0: d.workers }));
  if (d.capital) out.push(say("رأس المال: {{v0}}", { v0: n(d.capital) }));
  for (const m of d.months) {
    out.push(
      say("{{v0}}: مبيعات {{v1}}، مشتريات {{v2}}، TVA محصّلة {{v3}}، TVA مخصومة {{v4}}", {
        v0: m.month,
        v1: n(m.sales),
        v2: n(m.purchases),
        v3: n(m.collected),
        v4: n(m.deducted),
      }),
    );
  }
  for (const k of d.kinds) {
    out.push(say("مشتريات 12 شهراً، {{v0}}: {{v1}}", { v0: say(k.name), v1: n(k.ht) }));
  }
  if (d.biggest !== null) {
    out.push(say("حصة أكبر زبون من المبيعات: {{v0}}%", { v0: d.biggest }));
  }
  if (d.customers.count) {
    out.push(
      owed(
        "لم يدفعه الزبائن بعد: {{v0}} (عدد الفواتير {{v1}}).",
        "المتأخر منها: {{v0}} (عدد الفواتير {{v1}}).",
        d.customers,
      ),
    );
  }
  if (d.suppliers.count) {
    out.push(
      owed(
        "لم يُدفع للمورّدين بعد: {{v0}} (عدد الفواتير {{v1}}).",
        "المتأخر منها: {{v0}} (عدد الفواتير {{v1}}).",
        d.suppliers,
      ),
    );
  }
  if (d.wages.months) {
    out.push(
      say("الأجور (عدد الأشهر {{v0}}): خام {{v1}}، حصة المؤسسة في CNAS {{v2}}", {
        v0: d.wages.months,
        v1: n(d.wages.gross),
        v2: n(d.wages.employer),
      }),
    );
  }
  if (d.books) {
    out.push(
      say("من المحاسبة منذ أول السنة: النتيجة {{v0}}، والخزينة {{v1}}", {
        v0: n(d.books.net),
        v1: n(d.books.cash),
      }),
    );
    if (d.books.pending > 0) {
      out.push(
        say("مشتريات لم تدخل بعد في النتيجة، تُحسب عند إقفال الشهر: {{v0}}", {
          v0: n(d.books.pending),
        }),
      );
    }
  }
  for (const x of d.deadlines) {
    const title = say(x.title, x.vars);
    out.push(
      x.late
        ? say("أجل فات: {{v0}}، {{v1}}", { v0: title, v1: x.due })
        : say("أجل قادم: {{v0}}، {{v1}}", { v0: title, v1: x.due }),
    );
  }
  return out;
}
