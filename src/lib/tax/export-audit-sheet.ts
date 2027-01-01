import type { Company } from "@/components/invoices/model";
import { CONDITIONS, type EntriesFile } from "@/lib/audit-file";
import type { AuditFile } from "@/lib/audit-file.functions";
import { num } from "@/lib/dz";
import { buildPrintHtml, escapeHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { companyBlock, line, PAPER } from "@/lib/tax/paper";
import { isTrainingMode } from "@/lib/training-mode";

const french = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

/** The sheet that goes with the file of entries: what it holds, its fingerprint and the seals. */
export function printAuditSheet({
  company,
  year,
  file,
  audit,
}: {
  company: Company;
  year: number;
  file: EntriesFile & { hash: string };
  audit: AuditFile;
}) {
  const p = audit.publisher;
  const seals = audit.seals.filter((s) => s.key.startsWith(String(year)));
  const body = `
  <div class="paper">
    <div class="top">
      <div><h1>Fichier des écritures ${year}</h1><div dir="rtl">بطاقة ملف القيود الرقمي</div></div>
      <div class="ref"><div>Établi le – حُرّر في : <span class="ltr">${french(new Date().toISOString())}</span></div></div>
    </div>
    <div class="two">
      <div class="box"><div class="cap">Entreprise – المؤسسة</div>${companyBlock(company)}</div>
      <div class="box"><div class="cap">Logiciel – البرنامج</div>
        <b class="name">AuditNova</b>
        ${line("Éditeur", p?.name)}
        ${line("Identité", p?.identity)}
        ${line("Adresse", p?.address)}
        ${line("Engagement signé le", p?.file && p.signedOn ? french(p.signedOn) : null)}
      </div>
    </div>
    <h3>Le fichier – الملف</h3>
    <table>
      <tr><td>Nom</td><td class="n">Ecritures_comptables_${year}.csv</td></tr>
      <tr><td>Format</td><td>CSV, UTF-8, séparateur « ; »</td></tr>
      <tr><td>Nombre d'écritures – عدد القيود</td><td class="n">${num(file.entries)}</td></tr>
      <tr><td>Total débit – مجموع المدين</td><td class="n">${num(file.debit)} DA</td></tr>
      <tr><td>Total crédit – مجموع الدائن</td><td class="n">${num(file.credit)} DA</td></tr>
      <tr><td>Empreinte SHA-256 – البصمة</td><td class="ltr" style="word-break:break-all">${file.hash}</td></tr>
    </table>
    <h3>Mois clôturés et scellés – الأشهر المقفلة وأختامها</h3>
    ${
      seals.length
        ? `<table><thead><tr><th>Mois</th><th>Sceau</th><th>Conforme</th></tr></thead><tbody>${seals
            .map(
              (s) =>
                `<tr><td class="ltr">${s.key}</td><td class="ltr" style="word-break:break-all;font-size:11px">${escapeHtml(s.seal)}</td><td>${s.intact ? "Oui" : "Non"}</td></tr>`,
            )
            .join("")}</tbody></table>`
        : "<p>Aucun mois clôturé pour cette année. – لا شهر مقفل في هذه السنة.</p>"
    }
    <h3>Conservation – الحفظ</h3>
    <p>${CONDITIONS.map((c) => c.fr).join(", ")} : voir l'engagement de l'éditeur${p?.file ? "" : " (en cours d'établissement)"}.
    Livres et pièces à conserver dix ans.</p>
    <div class="sign"><div>Cachet et signature – الختم والتوقيع</div></div>
  </div>`;
  openPrintDocument(
    buildPrintHtml({
      title: `Fichier des écritures ${year}`,
      body,
      lang: "fr",
      dir: "ltr",
      extraStyles: PAPER,
      training: isTrainingMode(),
    }),
  );
}
