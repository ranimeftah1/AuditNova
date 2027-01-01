import type { Company } from "@/components/invoices/model";
import { loadXlsx } from "@/lib/browser-libs";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { num } from "@/lib/dz";
import { isIfu } from "@/lib/tax/deadlines";
import { companyBlock, line, PAPER } from "@/lib/tax/paper";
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
  /** A credit note names the invoice it corrects. */
  corrects?: { number: string; date: string } | null;
  party: PrintParty;
  totals: InvoiceTotals;
};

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
  <div class="paper">
    <div class="top">
      <div><h1>${inv.corrects ? "Facture d'avoir – فاتورة إنقاص" : "Facture – فاتورة"}</h1>
      ${
        inv.corrects
          ? `<div>En déduction de la facture – تُنقص من الفاتورة : <strong><span class="ltr">${escapeHtml(inv.corrects.number)}</span></strong>, <span class="ltr">${escapeHtml(inv.corrects.date)}</span></div>`
          : ""
      }</div>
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
      <tr class="due"><td>${inv.corrects ? "Montant de l'avoir – المبلغ المُنقَص" : "Net à payer – المبلغ الواجب دفعه"}</td><td class="n">${num(total)} DA</td></tr>
    </table>
    ${noVat ? `<p>Opération non soumise à la TVA : régime de l'impôt forfaitaire unique (IFU).<br />عملية غير خاضعة للرسم على القيمة المضافة: نظام الضريبة الجزافية الوحيدة.</p>` : ""}
    <div class="words">
      <div dir="ltr">${inv.corrects ? "Arrêté le présent avoir" : "Arrêtée la présente facture"} à la somme de : <b>${amountInFrench(total)}</b>.</div>
      <div dir="rtl">أوقفت هذه الفاتورة على مبلغ: <b>${amountInArabic(total)}</b>.</div>
    </div>
    <div class="sign"><div>Cachet et signature du vendeur – ختم البائع وتوقيعه</div></div>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `Facture ${inv.number}`,
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: PAPER,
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
      [inv.corrects ? "Facture d'avoir" : "Facture", inv.number],
      ...(inv.corrects ? [["En déduction de la facture", inv.corrects.number]] : []),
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
