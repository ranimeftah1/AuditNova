import { calcInvoiceTotals, calcPayrollLine, roundDzd } from "@/lib/tax/calculations";
import type { InvoiceNature, TvaRateKey } from "@/lib/tax/constants";

/**
 * The training company: one month of papers of an invented business, to record
 * with the real tools. The student's own records are then compared with these.
 */

export const TRAINING_PERIOD = { year: 2026, month: 3 } as const;
export const TRAINING_COMPANY = "مؤسسة الواحة للتوزيع (تدريب)";

/** Its card, so a student's printed papers are complete. Every number is made of zeros. */
export const TRAINING_CARD = {
  legal_name: TRAINING_COMPANY,
  legal_form: "sarl",
  tax_regime: "real",
  capital_dzd: 1_000_000,
  activity: "توزيع الأواني المنزلية",
  address: "حي الواحة، بسكرة",
  contact_phone: "000 00 00 00",
  rc: "07/00-0000000 B 00",
  nif: "000000000000000",
  nis: "000000000000000",
  ai: "00000000000",
};

export type TrainingInvoice = {
  id: string;
  number: string;
  date: string;
  type: "sale" | "purchase";
  nature: InvoiceNature;
  party: string;
  line: string;
  quantity: number;
  unitPrice: number;
  rate: TvaRateKey;
};

export const TRAINING_INVOICES: TrainingInvoice[] = [
  {
    id: "buy_goods",
    number: "FA-118",
    date: "2026-03-03",
    type: "purchase",
    nature: "goods",
    party: "شركة الهضاب للجملة",
    line: "أوانٍ منزلية، كرتونة",
    quantity: 60,
    unitPrice: 5000,
    rate: "standard",
  },
  {
    id: "sell_goods",
    number: "FV-001",
    date: "2026-03-08",
    type: "sale",
    nature: "goods",
    party: "محل النور",
    line: "أوانٍ منزلية، كرتونة",
    quantity: 40,
    unitPrice: 12500,
    rate: "standard",
  },
  {
    id: "buy_service",
    number: "FT-77",
    date: "2026-03-12",
    type: "purchase",
    nature: "transport",
    party: "نقل السهول",
    line: "نقل البضاعة إلى المخزن",
    quantity: 1,
    unitPrice: 40000,
    rate: "standard",
  },
  {
    id: "sell_reduced",
    number: "FV-002",
    date: "2026-03-20",
    type: "sale",
    nature: "goods",
    party: "مؤسسة الأمل",
    line: "منتوج خاضع للمعدل المخفض 9%",
    quantity: 100,
    unitPrice: 2000,
    rate: "reduced",
  },
];

export const TRAINING_SLIPS = [
  { id: "pay_said", name: "سعيد بن عمر", job: "بائع", gross: 45000 },
  { id: "pay_nawal", name: "نوال حمدي", job: "مسيّرة المخزن", gross: 62000 },
] as const;

/** What is left in the store on the last day: 20 of the 60 boxes, at the price they were bought. */
export const TRAINING_STOCK = { quantity: 20, unitPrice: 5000, value: 100_000 } as const;

export const totalsOf = (i: TrainingInvoice) =>
  calcInvoiceTotals([
    { description: i.line, quantity: i.quantity, unitPrice: i.unitPrice, tvaRateKey: i.rate },
  ]);

const sum = (xs: number[]) => roundDzd(xs.reduce((a, b) => a + b, 0));

/** What the month must give when every paper is recorded well. */
export function trainingAnswers() {
  const of = (type: "sale" | "purchase") =>
    TRAINING_INVOICES.filter((i) => i.type === type).map(totalsOf);
  const collected = sum(of("sale").map((t) => t.totalTva));
  const deductible = sum(of("purchase").map((t) => t.totalTva));
  const slips = TRAINING_SLIPS.map((s) =>
    calcPayrollLine({ employeeName: s.name, grossSalary: s.gross }),
  );
  const ht = (type: "sale" | "purchase", nature: InvoiceNature) =>
    sum(
      TRAINING_INVOICES.filter((i) => i.type === type && i.nature === nature).map(
        (i) => totalsOf(i).totalHt,
      ),
    );
  return {
    /** Result before tax, once the stock is counted. */
    result: roundDzd(
      ht("sale", "goods") -
        (ht("purchase", "goods") - TRAINING_STOCK.value) -
        ht("purchase", "transport") -
        sum(slips.map((s) => s.grossSalary + s.cnasEmployer)),
    ),
    collected,
    deductible,
    net: roundDzd(collected - deductible),
    irg: sum(slips.map((s) => s.irg)),
    clients: sum(of("sale").map((t) => t.totalTtc)),
    suppliers: sum(of("purchase").map((t) => t.totalTtc)),
  };
}

export type TrainingRecords = {
  invoices: {
    invoice_number: string;
    invoice_date: string;
    invoice_type: string;
    nature: string;
    totalHt: number;
    totalTva: number;
  }[];
  slips: { employee_name: string; gross_salary: number }[];
  g50: { tvaNet: number; irg: number; validated: boolean } | null;
  /** Balance of the accounts 411 and 401. */
  clients: number;
  suppliers: number;
  /** March closed, with the value written for the stock. */
  closing: { stock: number } | null;
};

export type TaskState = { id: string; state: "todo" | "wrong" | "done"; hint: string };

const near = (a: number, b: number) => Math.abs(a - b) <= 1;
const plain = (s: string) => s.replace(/[\s\-_/.]/g, "").toLowerCase();
/** The same name written with or without its hamzas and spaces. */
const sameName = (a: string, b: string) => {
  const n = (s: string) =>
    s.replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, "");
  return n(a) === n(b);
};

/** Compares what the student recorded with the papers, and says what to look at. */
export function checkTraining(r: TrainingRecords): TaskState[] {
  const out: TaskState[] = TRAINING_INVOICES.map((paper) => {
    const row = r.invoices.find((i) => plain(i.invoice_number) === plain(paper.number));
    const t = totalsOf(paper);
    const wrong = (hint: string): TaskState => ({ id: paper.id, state: "wrong", hint });
    if (!row) return { id: paper.id, state: "todo", hint: "" };
    if (row.invoice_type !== paper.type) {
      return wrong(
        paper.type === "sale"
          ? "هذه فاتورة بيع: غيّر نوع الفاتورة."
          : "هذه فاتورة شراء: غيّر نوع الفاتورة.",
      );
    }
    if (row.invoice_date !== paper.date) return wrong("راجع تاريخ الفاتورة.");
    if (!near(row.totalHt, t.totalHt)) return wrong("المبلغ خارج الرسم لا يطابق الوثيقة.");
    if (!near(row.totalTva, t.totalTva)) return wrong("المبلغ صحيح، لكن معدل TVA غير صحيح.");
    if (row.nature !== paper.nature) {
      return wrong("المبالغ صحيحة، لكن طبيعة العملية غير صحيحة. ماذا اشترت المؤسسة أو باعت؟");
    }
    return { id: paper.id, state: "done", hint: "" };
  });
  for (const paper of TRAINING_SLIPS) {
    const row = r.slips.find((s) => sameName(s.employee_name, paper.name));
    out.push(
      !row
        ? { id: paper.id, state: "todo", hint: "" }
        : near(row.gross_salary, paper.gross)
          ? { id: paper.id, state: "done", hint: "" }
          : { id: paper.id, state: "wrong", hint: "راجع الأجر الخام." },
    );
  }
  const papersDone = out.every((t) => t.state === "done");
  const a = trainingAnswers();
  out.push(
    !r.g50
      ? { id: "g50", state: "todo", hint: "" }
      : near(r.g50.tvaNet, a.net) && near(r.g50.irg, a.irg)
        ? { id: "g50", state: "done", hint: "" }
        : {
            id: "g50",
            state: "wrong",
            hint: papersDone
              ? "افتح G50 لشهر مارس 2026 وحدّثه من الفواتير والأجور، ثم احفظه."
              : "صحّح الفواتير والكشوف أولاً، ثم حدّث التصريح.",
          },
  );
  out.push(
    r.clients === 0 && r.suppliers === 0
      ? { id: "balance", state: "todo", hint: "" }
      : near(r.clients, a.clients) && near(r.suppliers, a.suppliers)
        ? { id: "balance", state: "done", hint: "" }
        : { id: "balance", state: "wrong", hint: "رصيد ح/411 أو ح/401 لا يطابق مجموع الفواتير." },
  );
  out.push(
    !r.closing
      ? { id: "closing", state: "todo", hint: "" }
      : near(r.closing.stock, TRAINING_STOCK.value)
        ? { id: "closing", state: "done", hint: "" }
        : {
            id: "closing",
            state: "wrong",
            hint: "قيمة المخزون لا تطابق الجرد. أعد فتح الشهر من «إقفال الشهر» ثم صحّحها.",
          },
  );
  return out;
}
