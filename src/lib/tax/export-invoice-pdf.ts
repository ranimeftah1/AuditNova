import type { Company } from "@/components/invoices/model";
import { loadXlsx } from "@/lib/browser-libs";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { num } from "@/lib/dz";
import { FORM_NAMES, isIfu, type LegalForm } from "@/lib/tax/deadlines";
import { METHOD_FR, METHOD_NAMES, type PaymentMethod } from "@/lib/tax/invoicing";
import { amountInArabic, amountInFrench } from "@/lib/tax/words";
import { isTrainingMode } from "@/lib/training-mode";
import { toPay, type InvoiceTotals } from "./calculations";

export type PrintParty = {
  name: string;
  nif?: string | null;
  rc?: string | null;
  nis?: string | null;
  address?: string | null;
};
export type PrintInvoice = {
  number: string;
  date: string;
  due?: string | null;
  method?: PaymentMethod | "" | null;
  /** The company of the file: seller of a sale, buyer of a purchase. */
  company: Company;
  sale: boolean;
  party: PrintParty;
  totals: InvoiceTotals;
};

const STYLES = `
  .inv { font-size: 13px; line-height: 1.55; color: #111827; }
  .inv h1 { font-size: 26px; margin: 0; }
  .inv .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; border-bottom: 2px solid #0b1e47; padding-bottom: 12px; }
  .inv .ref { text-align: end; }
  .inv .ref strong { font-size: 16px; }
  .inv .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 16px 0; }
  .inv .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 12px; }
  .inv .box b.name { display: block; font-size: 15px; }
  .inv .box .cap { color: #6b7280; font-size: 11px; }
  .inv table { width: 100%; border-collapse: collapse; }
  .inv th { background: #f3f4f6; font-weight: 600; }
  .inv th, .inv td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: start; vertical-align: top; }
  .inv .n { text-align: end; white-space: nowrap; direction: ltr; unicode-bidi: isolate; }
  .inv .sum { width: 60%; margin-inline-start: auto; margin-top: 10px; }
  .inv .sum td:first-child { width: 60%; }
  .inv .due td { font-weight: 700; font-size: 15px; background: #eef4ff; }
  .inv .words { margin-top: 14px; border-inline-start: 3px solid #0b1e47; padding-inline-start: 10px; }
  .inv .sign { display: flex; justify-content: space-between; margin-top: 28px; min-height: 110px; }
  .inv .sign div { width: 45%; border-top: 1px dashed #9ca3af; padding-top: 6px; }
  .inv .ltr { direction: ltr; unicode-bidi: isolate; }
`;

const line = (fr: string, value: string | number | null | undefined) =>
  value === null || value === undefined || value === ""
    ? ""
    : `<div>${fr} : <span class="ltr">${escapeHtml(String(value))}</span></div>`;

function companyBlock(co: Company): string {
  if (!co) return "<b class='name'>—</b>";
  const form = co.legal_form && co.legal_form !== "other" ? co.legal_form : null;
  const formText =
    form === "person" ? "Personne physique" : form ? FORM_NAMES[form as LegalForm] : null;
  return `
    <b class="name">${escapeHtml(co.legal_name)}</b>
    ${line("Forme juridique", formText)}
    ${co.capital_dzd ? line("Capital social", `${num(Number(co.capital_dzd))} DA`) : ""}
    ${co.activity ? `<div>Activité : <bdi>${escapeHtml(co.activity)}</bdi></div>` : ""}
    ${co.address ? `<div><bdi>${escapeHtml(co.address)}</bdi></div>` : ""}
    ${line("Tél", co.contact_phone)}
    ${line("E-mail", co.contact_email)}
    ${line("RC", co.rc)}
    ${line("NIF", co.nif)}
    ${line("NIS", co.nis)}
    ${line("AI", co.ai)}`;
}

const partyBlock = (p: PrintParty) => `
    <b class="name">${escapeHtml(p.name || "—")}</b>
    ${p.address ? `<div><bdi>${escapeHtml(p.address)}</bdi></div>` : ""}
    ${line("RC", p.rc)}
    ${line("NIF", p.nif)}
    ${line("NIS", p.nis)}`;

/** A bilingual invoice with the mentions asked for by the decree 05-468 (10 December 2005). */
export function exportInvoicePdf(inv: PrintInvoice) {
  const { totals } = inv;
  const total = toPay(totals);
  const stamp = totals.stampDuty ?? 0;
  const noVat = inv.sale && isIfu(inv.company?.tax_regime);
  const mine = companyBlock(inv.company);
  const other = partyBlock(inv.party);
  const [seller, buyer] = inv.sale ? [mine, other] : [other, mine];
  const method = inv.method ? `${METHOD_FR[inv.method]} – ${METHOD_NAMES[inv.method]}` : null;
  const rates = [...new Set(totals.lines.map((l) => l.rate))].filter((r) => r > 0);
  const rows = totals.lines
    .map(
      (l) => `<tr>
        <td><bdi>${escapeHtml(l.description)}</bdi></td>
        <td class="n">${num(l.quantity)}</td>
        <td class="n">${num(l.unitPrice)}</td>
        <td class="n">${Math.round(l.rate * 100)}%</td>
        <td class="n">${num(l.ht)}</td>
      </tr>`,
    )
    .join("");
  const vat = rates
    .map((r) => {
      const ls = totals.lines.filter((l) => l.rate === r);
      const amount = ls.reduce((s, l) => s + l.tva, 0);
      return `<tr><td>TVA ${Math.round(r * 100)}%</td><td class="n">${num(Math.round(amount * 100) / 100)}</td></tr>`;
    })
    .join("");
  const body = `
  <div class="inv">
    <div class="top">
      <div><h1>Facture – فاتورة</h1></div>
      <div class="ref">
        <div><strong>N° <span class="ltr">${escapeHtml(inv.number)}</span></strong></div>
        <div>Date – التاريخ : <span class="ltr">${escapeHtml(inv.date)}</span></div>
        ${inv.due ? `<div>Règlement au plus tard – أجل الدفع : <span class="ltr">${escapeHtml(inv.due)}</span></div>` : ""}
        ${method ? `<div>Mode de paiement – طريقة الدفع : ${method}</div>` : ""}
      </div>
    </div>
    <div class="two">
      <div class="box"><div class="cap">Vendeur – البائع</div>${seller}</div>
      <div class="box"><div class="cap">Client – الزبون</div>${buyer}</div>
    </div>
    <table>
      <thead><tr>
        <th>Désignation – التعيين</th><th class="n">Qté</th><th class="n">Prix unitaire HT</th><th class="n">TVA</th><th class="n">Montant HT (DA)</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <table class="sum">
      <tr><td>Total HT – المجموع دون الرسم</td><td class="n">${num(totals.totalHt)}</td></tr>
      ${vat}
      <tr><td>Total TTC – المجموع مع الرسم</td><td class="n">${num(totals.totalTtc)}</td></tr>
      ${stamp ? `<tr><td>Droit de timbre – طابع المخالصة</td><td class="n">${num(stamp)}</td></tr>` : ""}
      <tr class="due"><td>Net à payer – المبلغ الواجب دفعه</td><td class="n">${num(total)} DA</td></tr>
    </table>
    ${noVat ? `<p>Opération non soumise à la TVA : régime de l'impôt forfaitaire unique (IFU).<br />عملية غير خاضعة للرسم على القيمة المضافة: نظام الضريبة الجزافية الوحيدة.</p>` : ""}
    <div class="words">
      <div dir="ltr">Arrêtée la présente facture à la somme de : <b>${amountInFrench(total)}</b>.</div>
      <div dir="rtl">أوقفت هذه الفاتورة على مبلغ: <b>${amountInArabic(total)}</b>.</div>
    </div>
    <div class="sign"><div>Cachet et signature du vendeur – ختم البائع وتوقيعه</div></div>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `Facture ${inv.number}`,
      body,
      extraStyles: STYLES,
      training: isTrainingMode(),
    }),
  );
}

export function exportInvoiceExcel(inv: PrintInvoice) {
  void loadXlsx().then((XLSX) => {
    const { totals } = inv;
    const name = inv.company?.legal_name ?? "";
    const rows: (string | number)[][] = [
      ...(isTrainingMode() ? [["تدريب — SPÉCIMEN"]] : []),
      ["Facture", inv.number],
      ["Date", inv.date],
      ["Échéance", inv.due ?? ""],
      ["Vendeur", inv.sale ? name : inv.party.name],
      ["Client", inv.sale ? inv.party.name : name],
      [],
      ["Désignation", "Quantité", "PU HT", "TVA %", "HT", "TVA", "TTC"],
    ];
    for (const l of totals.lines) {
      rows.push([l.description, l.quantity, l.unitPrice, l.rate * 100, l.ht, l.tva, l.ttc]);
    }
    rows.push(
      [],
      ["Total HT", totals.totalHt],
      ["Total TVA", totals.totalTva],
      ["Total TTC", totals.totalTtc],
      ["Droit de timbre", totals.stampDuty ?? 0],
      ["Net à payer", toPay(totals)],
    );
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [40, 14, 14, 10, 14, 14, 14].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Facture");
    XLSX.writeFile(wb, `Facture_${inv.number.replace(/[\\/:*?"<>|]/g, "-")}.xlsx`);
  });
}
