/**
 * Accounting entries written from the data a company enters once: invoices,
 * payslips and the validated G50. Accounts follow the Algerian SCF. These are pure
 * functions; the server stores what they return (see `replace_source_entry`).
 */
import {
  roundDzd,
  type G50Result,
  type InvoiceTotals,
  type PayrollInput,
  type TvaLineInput,
} from "./calculations";
import { INVOICE_ACCOUNTS, TVA_RATES, type InvoiceNature, type TvaRateKey } from "./constants";

export type EntryLine = { account_code: string; label: string; debit: number; credit: number };

export type BuiltEntry = {
  entry_date: string;
  reference: string;
  description: string;
  lines: EntryLine[];
};

const debit = (account_code: string, label: string, amount: number): EntryLine => ({
  account_code,
  label,
  debit: roundDzd(amount),
  credit: 0,
});
const credit = (account_code: string, label: string, amount: number): EntryLine => ({
  account_code,
  label,
  debit: 0,
  credit: roundDzd(amount),
});

/** Drops zero lines (an exempt invoice has no TVA line). */
const nonZero = (lines: EntryLine[]) => lines.filter((l) => l.debit !== 0 || l.credit !== 0);

export function isBalanced(lines: EntryLine[]): boolean {
  const d = lines.reduce((s, l) => s + l.debit, 0);
  const c = lines.reduce((s, l) => s + l.credit, 0);
  return Math.abs(d - c) <= 0.01;
}

/** Last day of a month, as YYYY-MM-DD (built directly: no time zone shift). */
export function monthEnd(year: number, month: number): string {
  const day = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const periodKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}`;

export type InvoiceForEntry = {
  invoice_number: string;
  invoice_date: string;
  invoice_type: "sale" | "purchase";
  nature: InvoiceNature;
  counterparty: string;
  totals: InvoiceTotals;
};

export function buildInvoiceEntry(inv: InvoiceForEntry): BuiltEntry {
  const { totalHt, totalTva, totalTtc } = inv.totals;
  const account = INVOICE_ACCOUNTS[inv.invoice_type][inv.nature];
  const lines =
    inv.invoice_type === "sale"
      ? [
          debit("411", inv.counterparty, totalTtc),
          credit(account, `Vente ${inv.invoice_number}`, totalHt),
          credit("4457", "TVA collectée", totalTva),
        ]
      : [
          debit(account, `Achat ${inv.invoice_number}`, totalHt),
          debit("4456", "TVA récupérable", totalTva),
          credit("401", inv.counterparty, totalTtc),
        ];
  return {
    entry_date: inv.invoice_date,
    reference: inv.invoice_number,
    description: `${inv.invoice_type === "sale" ? "Facture de vente" : "Facture d'achat"} ${inv.invoice_number} — ${inv.counterparty}`,
    lines: nonZero(lines),
  };
}

export type SlipForEntry = {
  gross_salary: number;
  cnas_employee: number;
  cnas_employer: number;
  irg: number;
  net_salary: number;
};

/** One entry for all the payslips of a month (journal de paie); null when none. */
export function buildPayrollMonthEntry(
  year: number,
  month: number,
  slips: SlipForEntry[],
): BuiltEntry | null {
  if (slips.length === 0) return null;
  const sum = (k: keyof SlipForEntry) => roundDzd(slips.reduce((s, x) => s + Number(x[k]), 0));
  const key = periodKey(year, month);
  return {
    entry_date: monthEnd(year, month),
    reference: `PAIE-${key}`,
    description: `Paie ${key} (${slips.length})`,
    lines: nonZero([
      debit("631", "Salaires bruts", sum("gross_salary")),
      debit("635", "CNAS part patronale", sum("cnas_employer")),
      credit("421", "Salaires nets à payer", sum("net_salary")),
      credit(
        "431",
        "CNAS (parts salariale et patronale)",
        sum("cnas_employee") + sum("cnas_employer"),
      ),
      credit("442", "IRG retenu à la source", sum("irg")),
    ]),
  };
}

/**
 * TVA settlement of a validated G50: collected and deductible TVA are closed
 * against the TVA to pay (44551) or a credit carried to the next month (44567).
 */
export function buildG50SettlementEntry(
  year: number,
  month: number,
  tva: G50Result["tva"],
): BuiltEntry | null {
  const carried = tva.creditCarried ?? 0;
  const toCarry = tva.creditToCarry ?? 0;
  if (tva.collectee === 0 && tva.deductible === 0 && carried === 0) return null;
  const key = periodKey(year, month);
  return {
    entry_date: monthEnd(year, month),
    reference: `G50-${key}`,
    description: `Liquidation TVA — G50 ${key}`,
    lines: nonZero([
      debit("4457", "TVA collectée", tva.collectee),
      credit("4456", "TVA récupérable", tva.deductible),
      // 44567 holds the running credit: it goes down by the credit used and up
      // by the new credit, so one net line keeps its balance equal to the credit.
      toCarry >= carried
        ? debit("44567", "Crédit de TVA à reporter", toCarry - carried)
        : credit("44567", "Crédit de TVA imputé", carried - toCarry),
      credit("44551", "TVA à décaisser", tva.net),
    ]),
  };
}

/** Credit to bring forward, read from the previous month's saved computation. */
export function creditFromPrevious(computed: unknown): number {
  const v = (computed as { tva?: { creditToCarry?: unknown } } | null)?.tva?.creditToCarry;
  return typeof v === "number" && v > 0 ? v : 0;
}

type InvoiceForG50 = { invoice_type: string; totals: unknown };
type SlipForG50 = {
  employee_name: string;
  matricule?: string | null;
  gross_salary: number;
  days_worked?: number | null;
};

const RATE_LABEL: Record<TvaRateKey, string> = { standard: "19%", reduced: "9%", exempt: "0%" };
const RATE_ORDER: TvaRateKey[] = ["standard", "reduced", "exempt"];

/** G50 lines built from a month's invoices (grouped by direction and rate) and payslips. */
export function deriveG50Sources(invoices: InvoiceForG50[], slips: SlipForG50[]) {
  const bases = new Map<string, number>();
  for (const inv of invoices) {
    const type = inv.invoice_type === "purchase" ? "deductible" : "collectee";
    const lines = ((inv.totals as InvoiceTotals | null)?.lines ?? []) as InvoiceTotals["lines"];
    for (const l of lines) {
      const k = `${type}:${l.tvaRateKey}`;
      bases.set(k, roundDzd((bases.get(k) ?? 0) + Number(l.ht)));
    }
  }
  const tvaLines: TvaLineInput[] = [];
  for (const type of ["collectee", "deductible"] as const) {
    for (const rateKey of RATE_ORDER) {
      const baseHt = bases.get(`${type}:${rateKey}`);
      if (baseHt === undefined) continue;
      const what = type === "collectee" ? "مبيعات الشهر" : "مشتريات الشهر";
      tvaLines.push({
        label: `${what} — ${RATE_LABEL[rateKey]}`,
        baseHt,
        rateKey,
        type,
        source: "invoices",
      });
    }
  }
  const tvaOf = (type: "collectee" | "deductible") =>
    roundDzd(
      tvaLines
        .filter((l) => l.type === type)
        .reduce((s, l) => s + roundDzd(l.baseHt * TVA_RATES[l.rateKey]), 0),
    );
  const payrollLines: PayrollInput[] = slips.map((s) => ({
    employeeName: s.employee_name,
    ...(s.matricule ? { matricule: s.matricule } : {}),
    grossSalary: Number(s.gross_salary),
    ...(s.days_worked != null ? { daysWorked: s.days_worked } : {}),
    source: "payroll",
  }));
  return {
    tvaLines,
    payrollLines,
    invoiceTva: { collectee: tvaOf("collectee"), deductible: tvaOf("deductible") },
  };
}
