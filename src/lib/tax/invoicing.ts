import { roundDzd } from "@/lib/tax/calculations";

/** How an invoice is settled. Only cash carries the stamp duty. */
export const PAYMENT_METHODS = ["transfer", "cheque", "card", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const METHOD_NAMES: Record<PaymentMethod, string> = {
  transfer: "تحويل",
  cheque: "صك",
  card: "بطاقة",
  cash: "نقداً",
};
/** The same words on a printed invoice, whatever the language of the page. */
export const METHOD_FR: Record<PaymentMethod, string> = {
  transfer: "Virement",
  cheque: "Chèque",
  card: "Carte",
  cash: "Espèces",
};

/**
 * Stamp duty on a sum paid in cash (Code du timbre, art. 100, amended by the
 * finance law for 2025, art. 46): nothing up to 300 DA, then 1, 1.50 or 2 DA for
 * each 100 DA, a started 100 counting as whole, on the full amount. At least 5 DA.
 */
export function stampDuty(amount: number): number {
  if (amount <= 300) return 0;
  const perHundred = amount <= 30_000 ? 1 : amount <= 100_000 ? 1.5 : 2;
  return Math.max(5, roundDzd(Math.ceil(amount / 100) * perHundred));
}

/**
 * The number after the last one. The decree asks for a continuous series, so the
 * end is counted up and its zeros are kept; a series that carries the year
 * starts again with the new one.
 */
export function nextInvoiceNumber(last: string | null | undefined, year: number): string {
  const m = last?.trim().match(/^(.*?)(\d{1,9})$/);
  if (!m) return `${year}-0001`;
  const [, prefix, digits] = m;
  const old = prefix.match(/(?:^|\D)(20\d\d)(?!\d)/);
  if (old && Number(old[1]) !== year) {
    return `${prefix.replace(old[1], String(year))}${"1".padStart(digits.length, "0")}`;
  }
  return `${prefix}${String(Number(digits) + 1).padStart(digits.length, "0")}`;
}

export type InvoiceState = "paid" | "late" | "partial" | "open";

/** Whole days from one YYYY-MM-DD to another. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function paymentState(
  invoice: { total: number; due: string | null },
  paid: number,
  today: string,
): { state: InvoiceState; left: number; lateDays: number } {
  const left = roundDzd(Math.max(0, invoice.total - paid));
  if (left < 0.01) return { state: "paid", left: 0, lateDays: 0 };
  const lateDays = invoice.due ? Math.max(0, daysBetween(invoice.due, today)) : 0;
  if (lateDays > 0) return { state: "late", left, lateDays };
  return { state: paid > 0 ? "partial" : "open", left, lateDays: 0 };
}

/** What is still owed, by how long it has been due. */
export const AGES = ["not_due", "to30", "to60", "to90", "over90"] as const;
export type Age = (typeof AGES)[number];
export function ageing(rows: { left: number; lateDays: number }[]): Record<Age, number> {
  const out: Record<Age, number> = { not_due: 0, to30: 0, to60: 0, to90: 0, over90: 0 };
  for (const { left, lateDays: d } of rows) {
    const age: Age =
      d <= 0 ? "not_due" : d <= 30 ? "to30" : d <= 60 ? "to60" : d <= 90 ? "to90" : "over90";
    out[age] = roundDzd(out[age] + left);
  }
  return out;
}
