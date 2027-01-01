import { z } from "zod";
import type { InvoiceForm } from "@/components/invoices/model";
import { roundDzd, type InvoiceLineInput } from "@/lib/tax/calculations";
import {
  INVOICE_NATURES,
  isSaleNature,
  natureOf,
  TVA_RATES,
  type InvoiceNature,
  type TvaRateKey,
} from "@/lib/tax/constants";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/tax/invoicing";

/**
 * What a model reads on the picture of an invoice, checked and turned into the form
 * the member confirms. Nothing here is saved, and nothing is corrected in silence:
 * what does not add up becomes a note next to the form.
 */

const text = z.string().nullable();
const number = z.number().nullable();
const party = z.object({ name: text, nif: text, rc: text, nis: text, address: text });
export const readingSchema = z.object({
  is_invoice: z.boolean(),
  number: text,
  date: text,
  due_date: text,
  payment: z.enum(PAYMENT_METHODS).nullable(),
  kind: z.enum(INVOICE_NATURES).nullable(),
  seller: party,
  buyer: party,
  lines: z.array(
    z.object({
      description: text,
      quantity: number,
      unit_price: number,
      tva_percent: number,
      total: number,
    }),
  ),
  total_ht: number,
  total_tva: number,
  stamp_duty: number,
  total_to_pay: number,
});
export type InvoiceReading = z.infer<typeof readingSchema>;

/** The shape asked from the model: the same as above, in JSON Schema. */
export const readingShape = () => {
  const { $schema: _drop, ...shape } = z.toJSONSchema(readingSchema) as Record<string, unknown>;
  return shape;
};

export const READING_QUESTION = `The pictures are the pages of one Algerian invoice, in French, Arabic or both. Copy what is printed or written on it into the JSON shape.
Rules:
- Copy, never guess. Use null for anything missing or unreadable.
- Amounts are in dinars. "12 500,00", "12.500,00" and "12,500.00" all mean 12500. Write plain numbers.
- Dates as YYYY-MM-DD. Algerian invoices write the day first: 05/10/2026 is 2026-10-05.
- seller is who issues the invoice (vendeur, fournisseur, البائع). buyer is who receives it (client, doit, الزبون).
- unit_price and total of a line are before tax (HT). tva_percent is 19, 9 or 0.
- payment: "cash" for espèces/نقدا, "cheque" for chèque/صك, "transfer" for virement/تحويل, "card" for carte/بطاقة, else null.
- kind is what the buyer gets: goods (things bought to sell again), products (raw materials), services (studies, software, other services), supplies (electricity, water, gas, fuel, stationery), rent, repair, insurance, fees (accountant, lawyer, notary), ads (advertising), transport (carriage of goods), travel (hotel, tickets, restaurant), telecom (telephone, internet, post), equipment (machines, tools), assets (vehicles, computers, furniture).
- stamp_duty is the "timbre" amount. total_to_pay is the last total (net à payer).
- Lines continue from one page to the next: give each one once. The totals are on the last page.
- is_invoice is false when the pictures do not show an invoice, a proforma or a receipt.`;

// ------------------------------------------------------------------- reading the answer

/** "12 500,00", "12.500,00", "12,500.00", ٣٥٠ or a number: the amount, or null. */
export function amountOf(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const s = v
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/٫/g, ",")
    .replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const cut = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  const tail = cut < 0 ? "" : s.slice(cut + 1);
  // The last separator is a decimal point unless three digits follow it, as in 12,500.
  // "0,125" cannot be a group of thousands.
  const decimal = tail.length > 0 && (tail.length !== 3 || /^-?0?$/.test(s.slice(0, cut)));
  const whole = (decimal ? s.slice(0, cut) : s).replace(/[.,]/g, "");
  const n = Number(decimal ? `${whole}.${tail}` : whole);
  return Number.isFinite(n) ? n : null;
}

/** A date written the Algerian way or the ISO way; null when it is not a day of the calendar. */
export function dayOf(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const iso = v.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  const dmy = v.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})/);
  const [y, m, d] = iso
    ? [iso[1], iso[2], iso[3]]
    : dmy
      ? [dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3], dmy[2], dmy[1]]
      : [];
  if (!y) return null;
  const day = `${y}-${m!.padStart(2, "0")}-${d!.padStart(2, "0")}`;
  const t = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === day ? day : null;
}

const clean = (v: unknown): string | null => {
  const s =
    typeof v === "string" ? v.replace(/\s+/g, " ").trim() : typeof v === "number" ? String(v) : "";
  return s && !/^(null|n\/a|none|-+)$/i.test(s) ? s : null;
};
const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const partyOf = (v: unknown) => {
  const p = obj(v);
  return {
    name: clean(p.name),
    nif: clean(p.nif),
    rc: clean(p.rc),
    nis: clean(p.nis),
    address: clean(p.address),
  };
};

/** The answer of the model as a reading; null when it holds no JSON or no invoice. */
export function parseReading(answer: string): InvoiceReading | null {
  const from = answer.indexOf("{");
  const to = answer.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  let raw: Record<string, unknown>;
  try {
    raw = obj(JSON.parse(answer.slice(from, to + 1)));
  } catch {
    return null;
  }
  const payment = clean(raw.payment);
  const kind = clean(raw.kind);
  const reading: InvoiceReading = {
    is_invoice: raw.is_invoice !== false,
    number: clean(raw.number),
    date: dayOf(raw.date),
    due_date: dayOf(raw.due_date),
    payment: (PAYMENT_METHODS as readonly string[]).includes(payment ?? "")
      ? (payment as PaymentMethod)
      : null,
    kind: (INVOICE_NATURES as readonly string[]).includes(kind ?? "")
      ? (kind as InvoiceNature)
      : null,
    seller: partyOf(raw.seller),
    buyer: partyOf(raw.buyer),
    lines: (Array.isArray(raw.lines) ? raw.lines : []).slice(0, 50).map((l) => {
      const o = obj(l);
      return {
        description: clean(o.description),
        quantity: amountOf(o.quantity),
        unit_price: amountOf(o.unit_price),
        tva_percent: amountOf(o.tva_percent),
        total: amountOf(o.total),
      };
    }),
    total_ht: amountOf(raw.total_ht),
    total_tva: amountOf(raw.total_tva),
    stamp_duty: amountOf(raw.stamp_duty),
    total_to_pay: amountOf(raw.total_to_pay),
  };
  const empty =
    !reading.number && !reading.date && !reading.lines.length && reading.total_to_pay === null;
  return empty ? null : reading;
}

// --------------------------------------------------------------------- filling the form

/** `text` is Arabic with placeholders; the page puts it in the reader's language. */
export type ReadingNote = { text: string; vars?: Record<string, string | number> };

const letters = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(sarl|eurl|spa|spas|snc|ets|sas)\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

type Me =
  | { legal_name: string; trade_name?: string | null; nif?: string | null }
  | null
  | undefined;
/** Is this party the member's own company? By tax number first, then by name. */
function isMe(p: InvoiceReading["seller"], me: Me): boolean {
  if (!me) return false;
  if (digits(p.nif).length >= 9 && digits(p.nif) === digits(me.nif)) return true;
  const name = letters(p.name);
  return name.length >= 4 && [me.legal_name, me.trade_name].some((n) => n && letters(n) === name);
}

function rateKey(percent: number | null): TvaRateKey | null {
  if (percent === null) return null;
  const p = percent > 0 && percent < 1 ? percent * 100 : percent;
  const found = (Object.entries(TVA_RATES) as [TvaRateKey, number][]).find(
    ([, r]) => Math.abs(r * 100 - p) < 0.5,
  );
  return found?.[0] ?? null;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1;

/** An invoice already in the file, to notice the same paper read twice. */
export type KnownInvoice = { type: string; number: string; party: string; nif: string | null };
function alreadyThere(f: InvoiceForm, known: KnownInvoice[]) {
  const number = letters(f.invoice_number);
  if (!number) return false;
  return known.some(
    (k) =>
      k.type === f.invoice_type &&
      letters(k.number) === number &&
      (f.invoice_type === "sale" ||
        letters(k.party) === letters(f.party_name) ||
        (digits(k.nif).length >= 9 && digits(k.nif) === digits(f.party_nif))),
  );
}

/** What the paper says it adds up to, shown next to what the form adds up to. */
export type PaperTotals = { ht: number | null; tva: number | null; toPay: number | null };
export type ReadInvoice = {
  form: InvoiceForm;
  notes: ReadingNote[];
  totals: PaperTotals;
  /** The paper says what was bought or sold: it decides the account. */
  kindRead: boolean;
};

/** The form to confirm, and what the member should look at first. */
export function formOfReading(
  r: InvoiceReading,
  me: Me,
  { today, nextNumber, known = [] }: { today: string; nextNumber: string; known?: KnownInvoice[] },
): ReadInvoice {
  const notes: ReadingNote[] = [];
  const sale = isMe(r.seller, me);
  if (!sale && !isMe(r.buyer, me)) {
    notes.push({ text: "لم نجد اسم مؤسستك على الورقة. اعتبرناها فاتورة شراء: تأكد من النوع." });
  }
  // The rate of the whole invoice, for lines that do not carry their own.
  const whole =
    r.total_ht && r.total_tva !== null
      ? rateKey(Math.round((r.total_tva / r.total_ht) * 1000) / 10)
      : null;
  const read = r.lines.filter((l) => l.description || l.unit_price || l.total);
  // With a discount on the lines, their totals are right and price × quantity is not.
  const sumOfTotals = read.reduce((s, l) => s + (l.total ?? NaN), 0);
  const trustTotals = r.total_ht !== null && near(sumOfTotals, r.total_ht);
  let unsure = false;
  let discounted = false;
  const lines: InvoiceLineInput[] = read.map((l) => {
    const quantity =
      l.quantity && l.quantity > 0
        ? l.quantity
        : l.total && l.unit_price
          ? Math.round((l.total / l.unit_price) * 1000) / 1000 || 1
          : 1;
    let unitPrice = l.unit_price ?? (l.total !== null ? l.total / quantity : 0);
    if (trustTotals && l.total !== null && !near(quantity * unitPrice, l.total)) {
      discounted = true;
      unitPrice = l.total / quantity;
    }
    const key = rateKey(l.tva_percent) ?? whole;
    if (!key) unsure = true;
    return {
      description: (l.description ?? "").slice(0, 300),
      quantity,
      unitPrice: Math.max(0, Math.round(unitPrice * 10_000) / 10_000),
      tvaRateKey: key ?? "standard",
    };
  });
  if (!lines.length && r.total_ht) {
    lines.push({
      description: "",
      quantity: 1,
      unitPrice: r.total_ht,
      tvaRateKey: whole ?? "standard",
    });
    notes.push({ text: "لم نستطع قراءة الأسطر. وضعنا المجموع في سطر واحد: اكتب وصفه." });
  }
  if (discounted) notes.push({ text: "على الورقة تخفيض: كتبنا سعر كل سطر بعد التخفيض." });
  if (unsure) notes.push({ text: "نسبة TVA غير واضحة على الورقة. وضعنا 19%: صحّحها إن لزم." });

  const ht = roundDzd(lines.reduce((s, l) => s + roundDzd(l.quantity * l.unitPrice), 0));
  const tva = roundDzd(
    lines.reduce(
      (s, l) => s + roundDzd(roundDzd(l.quantity * l.unitPrice) * TVA_RATES[l.tvaRateKey]),
      0,
    ),
  );
  if (r.total_ht !== null && !near(ht, r.total_ht)) {
    notes.push({
      text: "مجموع الأسطر {{v0}} دج، والمكتوب على الورقة {{v1}} دج دون رسم. راجع الكميات والأسعار.",
      vars: { v0: ht, v1: r.total_ht },
    });
  } else if (r.total_tva !== null && !near(tva, r.total_tva)) {
    notes.push({
      text: "TVA المحسوبة {{v0}} دج، والمكتوبة على الورقة {{v1}} دج. راجع النسب.",
      vars: { v0: tva, v1: r.total_tva },
    });
  }
  if (!r.number && !sale) notes.push({ text: "رقم الفاتورة غير واضح: اكتبه من الورقة." });
  if (!r.date) {
    notes.push({ text: "التاريخ غير واضح. وضعنا تاريخ اليوم: صحّحه من الورقة." });
  } else if (r.date > today) {
    notes.push({ text: "التاريخ المقروء في المستقبل: {{v0}}. راجعه.", vars: { v0: r.date } });
  }
  const other = sale ? r.buyer : r.seller;
  if (!other.name) {
    notes.push({ text: sale ? "اسم الزبون غير واضح." : "اسم المورّد غير واضح." });
  }
  const type = sale ? "sale" : "purchase";
  const nature: InvoiceNature = sale
    ? isSaleNature(r.kind ?? "goods")
      ? (r.kind ?? "goods")
      : "services"
    : (r.kind ?? "goods");
  if (!r.kind) notes.push({ text: "لم نعرف طبيعة العملية من الورقة: اخترها." });
  const date = r.date ?? today;
  const form: InvoiceForm = {
    invoice_type: type,
    nature,
    invoice_number: (r.number ?? (sale ? nextNumber : "")).slice(0, 50),
    invoice_date: date,
    due_date: r.due_date && r.due_date >= date ? r.due_date : "",
    payment_method: r.payment ?? "",
    party_name: (other.name ?? "").slice(0, 200),
    party_nif: (other.nif ?? "").slice(0, 50),
    party_rc: (other.rc ?? "").slice(0, 50),
    party_nis: (other.nis ?? "").slice(0, 50),
    party_address: (other.address ?? "").slice(0, 500),
    lines: lines.length
      ? lines
      : [{ description: "", quantity: 1, unitPrice: 0, tvaRateKey: "standard" }],
  };
  if (alreadyThere(form, known)) {
    notes.unshift({ text: "هذه الفاتورة مسجّلة من قبل بنفس الرقم. لا تحفظها مرتين." });
  }
  return {
    form,
    notes,
    kindRead: r.kind !== null,
    totals: { ht: r.total_ht, tva: r.total_tva, toPay: r.total_to_pay },
  };
}

/** What the reading took the invoice for, in words: it decides the account. */
export const kindOf = (f: InvoiceForm) => natureOf(f.invoice_type, f.nature);
