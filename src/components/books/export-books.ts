import { accountNames } from "@/lib/tax/scf-chart";
import { balanceRows } from "@/components/books/BalanceTab";
import { ledgerOf, usedAccounts } from "@/components/books/LedgerTab";
import type { Books } from "@/lib/books.functions";
import { loadXlsx } from "@/lib/browser-libs";
import { incomeStatement } from "@/lib/tax/statements";
import { isTrainingMode } from "@/lib/training-mode";

/**
 * The books of a period in one workbook, in the French terms accountants and
 * their software use: journal, general ledger, trial balance, income statement.
 */
export async function exportBooks(books: Books, company: string) {
  const XLSX = await loadXlsx();
  const names = accountNames(books.accounts);
  const mark = isTrainingMode() ? [["تدريب — SPÉCIMEN"], []] : [];
  const head = (title: string) => [
    ...mark,
    [title],
    [company],
    [`Du ${books.from} au ${books.to}`],
    [],
  ];
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: (string | number)[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };

  add(
    "Journal",
    [
      ...head("Journal général"),
      ["Date", "Pièce", "Compte", "Intitulé", "Libellé", "Débit", "Crédit"],
      ...books.entries.flatMap((e) =>
        e.lines.map((l) => [
          e.date,
          e.reference ?? "",
          l.account_code,
          names.get(l.account_code) ?? "",
          l.label || e.description,
          l.debit,
          l.credit,
        ]),
      ),
    ],
    [12, 16, 10, 40, 44, 16, 16],
  );
  add(
    "Grand livre",
    [
      ...head("Grand livre"),
      ["Compte", "Intitulé", "Date", "Pièce", "Libellé", "Débit", "Crédit", "Solde"],
      ...usedAccounts(books).flatMap((code) => {
        const { opening, rows, closing } = ledgerOf(books, code);
        const name = names.get(code) ?? "";
        return [
          [code, name, books.from, "", "Solde antérieur", "", "", opening],
          ...rows.map((r) => [
            code,
            name,
            r.date,
            r.reference ?? "",
            r.text,
            r.debit,
            r.credit,
            r.balance,
          ]),
          [code, name, books.to, "", "Solde final", "", "", closing],
          [],
        ];
      }),
    ],
    [10, 40, 12, 16, 44, 16, 16, 16],
  );
  add(
    "Balance",
    [
      ...head("Balance générale"),
      ["Compte", "Intitulé", "Solde antérieur", "Débit", "Crédit", "Solde"],
      ...balanceRows(books).map((r) => [
        r.code,
        names.get(r.code) ?? "",
        r.opening,
        r.debit,
        r.credit,
        r.closing,
      ]),
    ],
    [10, 44, 18, 16, 16, 18],
  );
  add(
    "Résultat",
    [
      ...head("Compte de résultat par nature"),
      ["Rubrique", "Montant (DA)"],
      ...incomeStatement(books.period).lines.map((l) => [l.fr, l.amount]),
    ],
    [48, 20],
  );
  XLSX.writeFile(wb, `Comptabilite_${books.from}_${books.to}.xlsx`);
}
