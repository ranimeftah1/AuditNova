import type { Company } from "@/components/invoices/model";
import { num } from "@/lib/dz";
import { escapeHtml } from "@/lib/export-html-pdf";
import { FORM_NAMES, type LegalForm } from "@/lib/tax/deadlines";

/**
 * The look of the papers a company prints: invoice, G50 worksheet, payslip. They read
 * from the left, as French papers do, with the Arabic words beside the French ones.
 */
export const PAPER = `
  .paper { font-size: 13px; line-height: 1.55; color: #111827; }
  .paper h1 { font-size: 26px; margin: 0; }
  .paper .top { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; border-bottom: 2px solid #0b1e47; padding-bottom: 12px; }
  .paper .ref { text-align: end; }
  .paper .ref strong { font-size: 16px; }
  .paper .two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 16px 0; }
  .paper .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 12px; }
  .paper .box b.name { display: block; font-size: 15px; }
  .paper .box .cap { color: #6b7280; font-size: 11px; }
  .paper table { width: 100%; border-collapse: collapse; }
  .paper th { background: #eef2f8; color: #111827; font-weight: 600; }
  .paper th, .paper td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: start; vertical-align: top; }
  .paper .n { text-align: end; white-space: nowrap; direction: ltr; unicode-bidi: isolate; }
  .paper .sum { width: 60%; margin-inline-start: auto; margin-top: 10px; }
  .paper .sum td:first-child { width: 60%; }
  .paper .due td { font-weight: 700; font-size: 15px; background: #eef4ff; }
  .paper .words { margin-top: 14px; border-inline-start: 3px solid #0b1e47; padding-inline-start: 10px; }
  .paper .sign { display: flex; justify-content: space-between; margin-top: 28px; min-height: 110px; }
  .paper .sign div { width: 45%; border-top: 1px dashed #9ca3af; padding-top: 6px; }
  .paper .ltr { direction: ltr; unicode-bidi: isolate; }
  .paper h3 { margin: 18px 0 8px; font-size: 15px; }
  @media screen { body { max-width: 860px; margin: 0 auto; } .paper { margin-top: 52px; } }
`;

/** One mention in French and in figures; nothing when it is not known. */
export const line = (fr: string, value: string | number | null | undefined) =>
  value === null || value === undefined || value === ""
    ? ""
    : `<div>${fr} : <span class="ltr">${escapeHtml(String(value))}</span></div>`;

/** Who the company is, with the mentions asked for on its papers. */
export function companyBlock(co: Company): string {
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
