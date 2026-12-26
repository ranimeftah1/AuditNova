import type { Company } from "@/components/invoices/model";
import { loadXlsx } from "@/lib/browser-libs";
import { num } from "@/lib/dz";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { companyBlock, PAPER } from "@/lib/tax/paper";
import { isTrainingMode } from "@/lib/training-mode";
import type { G50Result } from "./calculations";

const period = (r: G50Result) =>
  r.period.quarterly
    ? `T${r.period.month / 3} ${r.period.year}`
    : `${String(r.period.month).padStart(2, "0")}/${r.period.year}`;

/** What is due, line by line; only the lines this return really has. */
function lines(r: G50Result): [string, number][] {
  const advance = r.ibs.tax === "irg" ? "Acompte IRG sur bénéfices" : "Acompte IBS";
  return (
    [
      ["TVA à payer – TVA الواجبة", Math.max(0, r.tva.net)],
      ["IRG retenu sur salaires – IRG المقتطع من الأجور", r.payroll.totalIrg],
      [`${advance} – التسبيق على الأرباح`, r.ibs.acompte],
      ["Taxe locale de solidarité – الرسم المحلي للتضامن", r.tls?.amount ?? 0],
    ] as [string, number][]
  ).filter(([, n], i) => i === 0 || n > 0);
}

/** A worksheet to copy onto the official form. It says so, and does not look like the form. */
export function exportG50Pdf({ company, result }: { company: Company; result: G50Result }) {
  const { tva, payroll } = result;
  const tvaRows = tva.lines
    .map(
      (l) => `<tr>
        <td><bdi>${escapeHtml(l.label)}</bdi></td>
        <td>${l.type === "collectee" ? "Collectée" : "Déductible"}</td>
        <td class="n">${Math.round(l.rate * 100)}%</td>
        <td class="n">${num(l.baseHt)}</td>
        <td class="n">${num(l.tvaAmount)}</td>
      </tr>`,
    )
    .join("");
  const payRows = payroll.lines
    .map(
      (l) => `<tr>
        <td><bdi>${escapeHtml(l.employeeName)}</bdi></td>
        <td class="n">${num(l.grossSalary)}</td>
        <td class="n">${num(l.cnasEmployee)}</td>
        <td class="n">${num(l.taxableBase)}</td>
        <td class="n">${num(l.irg)}</td>
      </tr>`,
    )
    .join("");
  const sum = (name: string, n: number) => `<tr><td>${name}</td><td class="n">${num(n)}</td></tr>`;
  const body = `
  <div class="paper">
    <div class="top">
      <div>
        <h1>Préparation du G50 – ورقة تحضير G50</h1>
        <div>Ce document n'est pas le formulaire officiel G n° 50. هذه ليست الاستمارة الرسمية.</div>
      </div>
      <div class="ref">
        <div><strong>Période – الفترة : <span class="ltr">${period(result)}</span></strong></div>
        <div>À déposer avant le – آخر أجل : <span class="ltr">${escapeHtml(result.deadline)}</span></div>
      </div>
    </div>
    <div class="box" style="margin:16px 0">${companyBlock(company)}</div>
    ${
      tvaRows
        ? `<h3>TVA</h3>
    <table>
      <thead><tr><th>Opérations – العمليات</th><th>Nature</th><th class="n">Taux</th><th class="n">Base HT (DA)</th><th class="n">TVA (DA)</th></tr></thead>
      <tbody>${tvaRows}</tbody>
    </table>
    <table class="sum">
      ${sum("TVA collectée", tva.collectee)}
      ${sum("TVA déductible", tva.deductible)}
      ${tva.creditCarried ? sum("Précompte antérieur – الرصيد السابق", tva.creditCarried) : ""}
      ${tva.creditToCarry ? sum("Précompte à reporter – الرصيد المرحّل", tva.creditToCarry) : ""}
    </table>`
        : ""
    }
    ${
      payRows
        ? `<h3>IRG / Salaires – الأجور</h3>
    <table>
      <thead><tr><th>Salarié – العامل</th><th class="n">Brut (DA)</th><th class="n">CNAS 9%</th><th class="n">Imposable</th><th class="n">IRG</th></tr></thead>
      <tbody>${payRows}</tbody>
    </table>`
        : ""
    }
    <h3>À payer – الواجب دفعه</h3>
    <table class="sum">
      ${lines(result)
        .map(([name, n]) => sum(name, n))
        .join("")}
      <tr class="due"><td>Total – المجموع</td><td class="n">${num(result.totalDue)} DA</td></tr>
    </table>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `G50 ${result.period.label}`,
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: PAPER,
      training: isTrainingMode(),
    }),
  );
}

export function exportG50Excel({ company, result }: { company: Company; result: G50Result }) {
  void loadXlsx().then((XLSX) => {
    const { tva, payroll } = result;
    const rows: (string | number)[][] = [
      ...(isTrainingMode() ? [["تدريب — SPÉCIMEN"]] : []),
      ["Préparation du G50", period(result)],
      ["Raison sociale", company?.legal_name ?? ""],
      ["NIF", company?.nif ?? ""],
      ["À déposer avant le", result.deadline],
      [],
      ["Opérations", "Nature", "Taux", "Base HT", "TVA"],
      ...tva.lines.map((l) => [
        l.label,
        l.type === "collectee" ? "Collectée" : "Déductible",
        l.rate,
        l.baseHt,
        l.tvaAmount,
      ]),
      [],
      ["Salarié", "Brut", "CNAS 9%", "Imposable", "IRG"],
      ...payroll.lines.map((l) => [
        l.employeeName,
        l.grossSalary,
        l.cnasEmployee,
        l.taxableBase,
        l.irg,
      ]),
      [],
      ["À payer", "Montant (DA)"],
      ["TVA collectée", tva.collectee],
      ["TVA déductible", tva.deductible],
      ["Précompte antérieur", tva.creditCarried ?? 0],
      ...lines(result),
      ["Total", result.totalDue],
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [48, 16, 14, 16, 16].map((wch) => ({ wch }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "G50");
    XLSX.writeFile(wb, `G50_${result.period.label}.xlsx`);
  });
}
