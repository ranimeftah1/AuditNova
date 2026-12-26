import {
  CNAS_EMPLOYEE_RATE,
  CNAS_EMPLOYER_RATE,
  G50_DEADLINE_DAY,
  IBS_RATES,
  IRG_ABATTEMENT_MONTHLY_CAP,
  IRG_ABATTEMENT_MONTHLY_MIN,
  IRG_ABATTEMENT_RATE,
  IRG_EXEMPTION_THRESHOLD,
  IRG_MONTHLY_BRACKETS,
  IRG_SECOND_ABATTEMENT_CEILING,
  TLS_RATES,
  TVA_RATES,
  type IbsRegime,
  type TlsActivity,
  type TvaRateKey,
} from "./constants";

export type TvaLineInput = {
  label: string;
  baseHt: number;
  rateKey: TvaRateKey;
  type: "collectee" | "deductible";
  /** Where the line came from: the month's invoices, or typed by hand. */
  source?: "invoices" | "manual";
};

export type TvaLineResult = TvaLineInput & {
  rate: number;
  tvaAmount: number;
};

export type PayrollInput = {
  employeeName: string;
  matricule?: string;
  grossSalary: number;
  daysWorked?: number;
  /** Where the line came from: the month's payslips, or typed by hand. */
  source?: "payroll" | "manual";
};

export type PayrollResult = PayrollInput & {
  cnasEmployee: number;
  cnasEmployer: number;
  irg: number;
  netSalary: number;
  taxableBase: number;
};

export type G50Input = {
  year: number;
  month: number;
  tvaLines: TvaLineInput[];
  payrollLines: PayrollInput[];
  /** "none" for every activity except mining and pipeline transport of hydrocarbons. */
  tlsActivity: TlsActivity;
  tlsBase: number;
  ibsRegime: IbsRegime;
  ibsBase: number;
  previousIbsAnnual?: number;
  /** TVA credit brought forward from the previous month (précompte). */
  tvaCreditCarried?: number;
};

export type G50Result = {
  period: { year: number; month: number; label: string };
  deadline: string;
  tva: {
    collectee: number;
    deductible: number;
    /** Credit brought forward and used this month. */
    creditCarried: number;
    /** TVA to pay: max(0, collected − deductible − credit brought forward). */
    net: number;
    /** Credit left over, carried to the next month. */
    creditToCarry: number;
    lines: TvaLineResult[];
  };
  payroll: {
    totalGross: number;
    totalCnasEmployee: number;
    totalCnasEmployer: number;
    totalIrg: number;
    totalNet: number;
    lines: PayrollResult[];
  };
  tls: { activity: TlsActivity; base: number; rate: number; amount: number };
  ibs: { base: number; rate: number; acompte: number; regime: IbsRegime };
  totalDue: number;
};

export type InvoiceLineInput = {
  description: string;
  quantity: number;
  unitPrice: number;
  tvaRateKey: TvaRateKey;
};

export type InvoiceTotals = {
  lines: Array<InvoiceLineInput & { ht: number; tva: number; ttc: number; rate: number }>;
  totalHt: number;
  totalTva: number;
  totalTtc: number;
  /** Cash only. Invoices saved before it existed do not have it. */
  stampDuty?: number;
  /** What is really paid: total with tax, plus the stamp duty. */
  totalToPay?: number;
};

/** What an invoice asks for, whenever it was saved. */
export const toPay = (t: Partial<InvoiceTotals> | null | undefined): number =>
  Number(t?.totalToPay ?? t?.totalTtc ?? 0) || 0;

export function roundDzd(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calcTvaLine(line: TvaLineInput): TvaLineResult {
  const rate = TVA_RATES[line.rateKey];
  return {
    ...line,
    rate,
    tvaAmount: roundDzd(line.baseHt * rate),
  };
}

export function calcTvaSummary(lines: TvaLineInput[]) {
  const computed = lines.map(calcTvaLine);
  const collectee = roundDzd(
    computed.filter((l) => l.type === "collectee").reduce((s, l) => s + l.tvaAmount, 0),
  );
  const deductible = roundDzd(
    computed.filter((l) => l.type === "deductible").reduce((s, l) => s + l.tvaAmount, 0),
  );
  return { lines: computed, collectee, deductible, net: roundDzd(collectee - deductible) };
}

/** IRG from the monthly barème, before any abatement. */
export function irgFromBareme(taxableIncome: number): number {
  let irg = 0;
  for (const bracket of IRG_MONTHLY_BRACKETS) {
    if (taxableIncome <= bracket.min) break;
    irg += (Math.min(taxableIncome, bracket.max) - bracket.min) * bracket.rate;
  }
  return irg;
}

/** Monthly IRG withheld on a salary, from its taxable income (gross − CNAS employee share). */
export function calcIrgFromTaxable(taxableIncome: number): number {
  if (taxableIncome <= IRG_EXEMPTION_THRESHOLD) return 0;
  const gross = irgFromBareme(taxableIncome);
  const abattement = Math.min(
    Math.max(gross * IRG_ABATTEMENT_RATE, IRG_ABATTEMENT_MONTHLY_MIN),
    IRG_ABATTEMENT_MONTHLY_CAP,
  );
  let irg = Math.max(0, gross - abattement);
  if (taxableIncome <= IRG_SECOND_ABATTEMENT_CEILING) {
    irg = (irg * 137) / 51 - 27925 / 8;
  }
  return roundDzd(Math.max(0, irg));
}

export function calcIrgMonthly(grossSalary: number): number {
  if (grossSalary <= 0) return 0;
  const cnasEmployee = roundDzd(grossSalary * CNAS_EMPLOYEE_RATE);
  return calcIrgFromTaxable(roundDzd(grossSalary - cnasEmployee));
}

export function calcPayrollLine(input: PayrollInput): PayrollResult {
  const grossSalary = roundDzd(input.grossSalary);
  const cnasEmployee = roundDzd(grossSalary * CNAS_EMPLOYEE_RATE);
  const cnasEmployer = roundDzd(grossSalary * CNAS_EMPLOYER_RATE);
  const taxableBase = roundDzd(grossSalary - cnasEmployee);
  const irg = calcIrgMonthly(grossSalary);
  const netSalary = roundDzd(grossSalary - cnasEmployee - irg);
  return {
    ...input,
    grossSalary,
    cnasEmployee,
    cnasEmployer,
    irg,
    netSalary,
    taxableBase,
  };
}

export function calcTls(base: number, activity: TlsActivity) {
  const rate = TLS_RATES[activity] ?? 0;
  const applied = rate > 0 ? roundDzd(base) : 0;
  return { activity, base: applied, rate, amount: roundDzd(applied * rate) };
}

export function calcIbsAcompte(base: number, regime: IbsRegime, previousIbsAnnual?: number) {
  const rate = IBS_RATES[regime];
  if (previousIbsAnnual && previousIbsAnnual > 0) {
    return { base, rate, acompte: roundDzd(previousIbsAnnual / 12), regime };
  }
  return { base: roundDzd(base), rate, acompte: roundDzd((base * rate) / 12), regime };
}

export function g50Deadline(year: number, month: number): string {
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  // Build the date string directly: toISOString() would shift it to the previous
  // day in time zones east of UTC (Algeria is UTC+1), showing the 19th, not the 20th.
  const mm = String(nextMonth).padStart(2, "0");
  const dd = String(G50_DEADLINE_DAY).padStart(2, "0");
  return `${nextYear}-${mm}-${dd}`;
}

export function sanitizeG50Lines(input: Pick<G50Input, "tvaLines" | "payrollLines">) {
  return {
    tvaLines: input.tvaLines.filter((l) => l.label.trim().length > 0 || l.baseHt > 0),
    payrollLines: input.payrollLines
      .filter((l) => l.employeeName.trim().length > 0)
      .map((l) => ({ ...l, employeeName: l.employeeName.trim() })),
  };
}

export function calcG50(input: G50Input): G50Result {
  const cleaned = sanitizeG50Lines(input);
  const summary = calcTvaSummary(cleaned.tvaLines);
  const creditCarried = roundDzd(Math.max(0, input.tvaCreditCarried ?? 0));
  const balance = roundDzd(summary.collectee - summary.deductible - creditCarried);
  const tva = {
    ...summary,
    creditCarried,
    net: Math.max(0, balance),
    creditToCarry: Math.max(0, -balance),
  };
  const payrollLines = cleaned.payrollLines.map(calcPayrollLine);
  const payroll = {
    lines: payrollLines,
    totalGross: roundDzd(payrollLines.reduce((s, l) => s + l.grossSalary, 0)),
    totalCnasEmployee: roundDzd(payrollLines.reduce((s, l) => s + l.cnasEmployee, 0)),
    totalCnasEmployer: roundDzd(payrollLines.reduce((s, l) => s + l.cnasEmployer, 0)),
    totalIrg: roundDzd(payrollLines.reduce((s, l) => s + l.irg, 0)),
    totalNet: roundDzd(payrollLines.reduce((s, l) => s + l.netSalary, 0)),
  };
  const tls = calcTls(input.tlsBase ?? 0, input.tlsActivity ?? "none");
  const ibs = calcIbsAcompte(input.ibsBase, input.ibsRegime, input.previousIbsAnnual);
  const totalDue = roundDzd(tva.net + payroll.totalIrg + tls.amount + ibs.acompte);
  const monthLabel = `${input.year}-${String(input.month).padStart(2, "0")}`;
  return {
    period: { year: input.year, month: input.month, label: monthLabel },
    deadline: g50Deadline(input.year, input.month),
    tva,
    payroll,
    tls,
    ibs,
    totalDue,
  };
}

/**
 * Stamp duty on a sum paid in cash (Code du timbre, art. 100, amended by the
 * finance law for 2025, art. 46): nothing up to 300 DA, then 1, 1.50 or 2 DA for
 * each 100 DA, a started 100 counting as whole, on the full amount. At least 5 DA.
 */
export function stampDuty(amount: number): number {
  if (amount <= 300) return 0;
  const perHundred = amount <= 30_000 ? 1 : amount <= 100_000 ? 1.5 : 2;
  return Math.max(5, roundDzd(Math.ceil(amount / 100) * perHundred));
}

export function calcInvoiceTotals(lines: InvoiceLineInput[], cash = false): InvoiceTotals {
  const computed = lines.map((line) => {
    const rate = TVA_RATES[line.tvaRateKey];
    const ht = roundDzd(line.quantity * line.unitPrice);
    const tva = roundDzd(ht * rate);
    return { ...line, ht, tva, ttc: roundDzd(ht + tva), rate };
  });
  const totalTtc = roundDzd(computed.reduce((s, l) => s + l.ttc, 0));
  const stamp = cash ? stampDuty(totalTtc) : 0;
  return {
    lines: computed,
    totalHt: roundDzd(computed.reduce((s, l) => s + l.ht, 0)),
    totalTva: roundDzd(computed.reduce((s, l) => s + l.tva, 0)),
    totalTtc,
    stampDuty: stamp,
    totalToPay: roundDzd(totalTtc + stamp),
  };
}
