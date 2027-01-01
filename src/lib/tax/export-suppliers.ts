import type { Company } from "@/components/invoices/model";
import { loadXlsx } from "@/lib/browser-libs";
import { roundDzd } from "@/lib/tax/calculations";
import type { ReviewInvoice } from "@/lib/tax/g50-review";
import { isTrainingMode } from "@/lib/training-mode";

/** Columns of the statement that goes with the return (CTCA art. 29). */
export const SUPPLIER_HEAD = [
  "NIF",
  "Nom ou raison sociale",
  "Adresse",
  "N° RC",
  "Date de la facture",
  "Référence de la facture",
  "Montant des achats HT (DA)",
  "TVA déduite (DA)",
];

/** One row for each purchase whose TVA is deducted, by supplier then by date; a credit note is negative. */
export function supplierRows(invoices: ReviewInvoice[]): (string | number)[][] {
  return invoices
    .filter((i) => i.type === "purchase" && i.tva !== 0 && !i.vatLost)
    .sort((a, b) => a.party.localeCompare(b.party) || a.date.localeCompare(b.date))
    .map((i) => [
      i.nif ?? "",
      i.party,
      i.address ?? "",
      i.rc ?? "",
      i.date.split("-").reverse().join("/"),
      i.number,
      i.ht,
      i.tva,
    ]);
}

export async function exportSuppliers(invoices: ReviewInvoice[], company: Company, period: string) {
  const XLSX = await loadXlsx();
  const rows = supplierRows(invoices);
  const sum = (col: number) => roundDzd(rows.reduce((s, r) => s + Number(r[col]), 0));
  const ws = XLSX.utils.aoa_to_sheet([
    ...(isTrainingMode() ? [["تدريب — SPÉCIMEN"], []] : []),
    ["État des fournisseurs — article 29 du code des taxes sur le chiffre d'affaires"],
    [company?.legal_name ?? "", `NIF : ${company?.nif ?? ""}`],
    [`Période : ${period}`],
    [],
    SUPPLIER_HEAD,
    ...rows,
    ["", "", "", "", "", "TOTAL", sum(6), sum(7)],
  ]);
  ws["!cols"] = [20, 34, 34, 18, 16, 22, 24, 18].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Fournisseurs");
  XLSX.writeFile(wb, `Etat_fournisseurs_${period}.xlsx`);
}
