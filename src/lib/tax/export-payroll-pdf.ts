import type { Company } from "@/components/invoices/model";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { num } from "@/lib/dz";
import { companyBlock, line, PAPER } from "@/lib/tax/paper";
import { amountInArabic, amountInFrench } from "@/lib/tax/words";
import { isTrainingMode } from "@/lib/training-mode";
import type { PayrollResult } from "./calculations";

export type SlipToPrint = PayrollResult & {
  year: number;
  month: number;
  job?: string | null;
  hiredOn?: string | null;
};

/** The payslip handed to the employee: what was earned, what was withheld, what is paid. */
export function exportPayrollPdf(slip: SlipToPrint, company: Company) {
  const period = `${String(slip.month).padStart(2, "0")}/${slip.year}`;
  const row = (name: string, rate: string, plus: number | null, minus: number | null) => `<tr>
      <td>${name}</td><td class="n">${rate}</td>
      <td class="n">${plus === null ? "" : num(plus)}</td>
      <td class="n">${minus === null ? "" : num(minus)}</td>
    </tr>`;
  const body = `
  <div class="paper">
    <div class="top">
      <div><h1>Fiche de paie – كشف الأجر</h1></div>
      <div class="ref"><strong>Période – الفترة : <span class="ltr">${period}</span></strong></div>
    </div>
    <div class="two">
      <div class="box"><div class="cap">Employeur – صاحب العمل</div>${companyBlock(company)}</div>
      <div class="box"><div class="cap">Salarié – العامل</div>
        <b class="name">${escapeHtml(slip.employeeName)}</b>
        ${line("Matricule", slip.matricule)}
        ${slip.job ? `<div>Poste : <bdi>${escapeHtml(slip.job)}</bdi></div>` : ""}
        ${line("Date de recrutement", slip.hiredOn)}
        ${line("Jours travaillés", slip.daysWorked)}
      </div>
    </div>
    <table>
      <thead><tr>
        <th>Rubrique – البند</th><th class="n">Taux</th><th class="n">Gains (DA)</th><th class="n">Retenues (DA)</th>
      </tr></thead>
      <tbody>
        ${row("Salaire brut – الأجر الخام", "", slip.grossSalary, null)}
        ${row("Sécurité sociale, part salariale – اشتراك العامل في CNAS", "9%", null, slip.cnasEmployee)}
        ${row("IRG sur salaire – الضريبة على الأجر", "", null, slip.irg)}
      </tbody>
    </table>
    <table class="sum">
      <tr><td>Salaire imposable – الأجر الخاضع للضريبة</td><td class="n">${num(slip.taxableBase)}</td></tr>
      <tr class="due"><td>Net à payer – الصافي</td><td class="n">${num(slip.netSalary)} DA</td></tr>
    </table>
    <div class="words">
      <div dir="ltr">Net à payer : <b>${amountInFrench(slip.netSalary)}</b>.</div>
      <div dir="rtl">الصافي: <b>${amountInArabic(slip.netSalary)}</b>.</div>
    </div>
    <p>Part patronale de sécurité sociale (26%), à la charge de l'employeur : <span class="ltr">${num(slip.cnasEmployer)} DA</span></p>
    <div class="sign"><div>Employeur – صاحب العمل</div><div>Salarié – العامل</div></div>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `Fiche de paie ${slip.year}-${String(slip.month).padStart(2, "0")}`,
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: PAPER,
      training: isTrainingMode(),
    }),
  );
}
