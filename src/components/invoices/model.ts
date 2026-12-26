import type { Tables } from "@/integrations/supabase/types";
import { toPay, type InvoiceLineInput, type InvoiceTotals } from "@/lib/tax/calculations";
import type { InvoiceNature } from "@/lib/tax/constants";
import { paymentState, type PaymentMethod } from "@/lib/tax/invoicing";

export type Invoice = Tables<"tax_invoices">;
export type Payment = Pick<
  Tables<"invoice_payments">,
  "id" | "invoice_id" | "paid_on" | "amount_dzd" | "method" | "note"
>;
export type Company = Tables<"companies"> | null | undefined;

export type InvoiceForm = {
  id?: string;
  invoice_type: "sale" | "purchase";
  nature: InvoiceNature;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  payment_method: PaymentMethod | "";
  party_name: string;
  party_nif: string;
  party_rc: string;
  party_nis: string;
  party_address: string;
  lines: InvoiceLineInput[];
};

export const isSale = (i: { invoice_type: string }) => i.invoice_type !== "purchase";
export const partyOf = (i: Invoice) => (isSale(i) ? i.buyer_name : i.seller_name);

/** Today in Algeria. */
export const todayIso = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

export type InvoiceView = {
  invoice: Invoice;
  total: number;
  paid: Payment[];
} & ReturnType<typeof paymentState>;

export function viewsOf(invoices: Invoice[], payments: Payment[], today: string): InvoiceView[] {
  const byInvoice = new Map<string, Payment[]>();
  for (const p of payments) {
    byInvoice.set(p.invoice_id, [...(byInvoice.get(p.invoice_id) ?? []), p]);
  }
  return invoices.map((invoice) => {
    const paid = byInvoice.get(invoice.id) ?? [];
    const total = toPay(invoice.totals as InvoiceTotals | null);
    const sum = paid.reduce((s, p) => s + Number(p.amount_dzd), 0);
    return {
      invoice,
      total,
      paid,
      ...paymentState({ total, due: invoice.due_date }, sum, today),
    };
  });
}

/**
 * What the decree 05-468 asks for and the invoice does not have yet. The seller's
 * part comes from the company card, written once for every invoice.
 */
export function missingFromCard(co: Company): string[] {
  if (!co) return ["بطاقة المؤسسة"];
  const legal = co.legal_form;
  return [
    [!co.address, "عنوان المؤسسة"],
    [!co.contact_phone, "الهاتف"],
    [!legal, "الشكل القانوني"],
    [!co.activity, "طبيعة النشاط"],
    [!co.rc, "رقم السجل التجاري (RC)"],
    [!co.nis, "رقم التعريف الإحصائي (NIS)"],
    [!co.nif, "رقم التعريف الجبائي (NIF)"],
    [legal && legal !== "person" && !co.capital_dzd, "رأس المال"],
  ]
    .filter(([missing]) => missing)
    .map(([, name]) => name as string);
}
