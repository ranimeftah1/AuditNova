import type { Company } from "@/components/invoices/model";
import type { IfuYear } from "@/lib/annual.functions";
import { loadXlsx } from "@/lib/browser-libs";
import { num } from "@/lib/dz";
import { buildPrintHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { ifuAdjustment, ifuOf, type IfuTurnover } from "@/lib/tax/ifu";
import { METHOD_FR, type PaymentMethod } from "@/lib/tax/invoicing";
import { companyBlock, PAPER } from "@/lib/tax/paper";
import { isTrainingMode } from "@/lib/training-mode";

const row = (name: string, n: number, due = false) =>
  `<tr${due ? ' class="due"' : ""}><td>${name}</td><td class="n">${num(n)}${due ? " DA" : ""}</td></tr>`;

/** Figures to copy onto the G12 and the G12 bis. */
export function printIfu({
  company,
  year,
  auto,
  expected,
  made,
}: {
  company: Company;
  year: number;
  auto: boolean;
  expected: IfuTurnover | null;
  made: IfuTurnover | null;
}) {
  const turnover = (t: IfuTurnover) =>
    row("Ventes et production – البيع والإنتاج", t.goods) +
    row("Services et autres – الخدمات وغيرها", t.services);
  const when = {
    june: `Avec la G12, avant le 30/06/${year}`,
    september: `Du 1er au 15/09/${year}`,
    december: `Du 1er au 15/12/${year}`,
  };
  const plan = expected ? ifuOf(expected, auto) : null;
  const end = made ? ifuAdjustment(expected ?? { goods: 0, services: 0 }, made, auto) : null;
  const body = `
  <div class="paper">
    <div class="top">
      <div>
        <h1>IFU ${year} – الضريبة الجزافية الوحيدة</h1>
        <div>Feuille de préparation, et non la déclaration officielle. ورقة تحضير وليست الاستمارة الرسمية.</div>
      </div>
    </div>
    <div class="box" style="margin:16px 0">${companyBlock(company)}</div>
    ${
      plan && expected
        ? `<h3>G12 – التصريح التقديري</h3>
    <table class="sum">${turnover(expected)}${row("IFU de l'année – ضريبة السنة", plan.due, true)}</table>
    <table class="sum">${plan.instalments.map((i) => row(when[i.key], i.amount)).join("")}</table>`
        : ""
    }
    ${
      end && made
        ? `<h3>G12 bis – التصريح النهائي (avant le 20/01/${year + 1})</h3>
    <table class="sum">${turnover(made)}${row("IFU dû – الضريبة المستحقة", end.after.due)}
      ${plan ? row("Déjà payé selon la G12 – المدفوع حسب G12", plan.due) : ""}
      ${row("Reste à payer – الباقي", plan ? end.extra : end.after.due, true)}</table>`
        : ""
    }
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `IFU ${year}`,
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: PAPER,
      training: isTrainingMode(),
    }),
  );
}

/** The two registers a flat-rate company keeps: purchases with their papers, and sales. */
export async function exportIfuRegisters(rows: IfuYear["rows"], company: string, year: number) {
  const XLSX = await loadXlsx();
  const wb = XLSX.utils.book_new();
  for (const [name, title, sale] of [
    ["Achats", "Registre des achats", false],
    ["Ventes", "Registre des ventes", true],
  ] as const) {
    const list = rows.filter((r) => r.sale === sale);
    const ws = XLSX.utils.aoa_to_sheet([
      ...(isTrainingMode() ? [["تدريب — SPÉCIMEN"]] : []),
      [title, year],
      [company],
      [],
      ["Date", "Facture", sale ? "Client" : "Fournisseur", "Nature", "Paiement", "Montant (DA)"],
      ...list.map((r) => [
        r.date,
        r.number,
        r.party,
        r.service ? "Services" : "Biens",
        r.method ? METHOD_FR[r.method as PaymentMethod] : "",
        r.amount,
      ]),
      ["Total", "", "", "", "", list.reduce((s, r) => s + r.amount, 0)],
    ]);
    ws["!cols"] = [12, 18, 34, 12, 12, 16].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  XLSX.writeFile(wb, `Registres_IFU_${year}.xlsx`);
}
