import { describe, expect, it } from "vitest";
import { calcG50, calcInvoiceTotals } from "./calculations";
import {
  buildG50SettlementEntry,
  buildInvoiceEntry,
  buildPaymentEntry,
  buildPayrollMonthEntry,
  creditFromPrevious,
  deriveG50Sources,
  isBalanced,
} from "./journal";
import { MOCK_G50_INPUT } from "./mock-data";

/** Accounts follow the Algerian SCF (4456 TVA récupérable, 4457 TVA collectée,
 * 44551 TVA à décaisser, 380 achats de marchandises, 631/635 charges de personnel). */

const amounts = (lines: { account_code: string; debit: number; credit: number }[]) =>
  Object.fromEntries(lines.map((l) => [l.account_code, l.debit || -l.credit]));

describe("invoice entries", () => {
  const totals = calcInvoiceTotals([
    { description: "A", quantity: 1, unitPrice: 100_000, tvaRateKey: "standard" },
  ]);

  it("writes a sale of goods to 411 / 700 / 4457", () => {
    const e = buildInvoiceEntry({
      invoice_number: "FAC-1",
      invoice_date: "2026-11-05",
      invoice_type: "sale",
      nature: "goods",
      counterparty: "Client A",
      totals,
    });
    expect(e.entry_date).toBe("2026-11-05");
    expect(e.reference).toBe("FAC-1");
    expect(amounts(e.lines)).toEqual({ "411": 119_000, "700": -100_000, "4457": -19_000 });
    expect(isBalanced(e.lines)).toBe(true);
  });

  it("uses 701 for products and 706 for services on sales", () => {
    const base = {
      invoice_number: "F",
      invoice_date: "2026-11-05",
      invoice_type: "sale" as const,
      counterparty: "C",
      totals,
    };
    expect(buildInvoiceEntry({ ...base, nature: "products" }).lines[1].account_code).toBe("701");
    expect(buildInvoiceEntry({ ...base, nature: "services" }).lines[1].account_code).toBe("706");
  });

  it("writes a purchase of services to 604 / 4456 / 401", () => {
    const e = buildInvoiceEntry({
      invoice_number: "ACH-7",
      invoice_date: "2026-11-10",
      invoice_type: "purchase",
      nature: "services",
      counterparty: "Fournisseur",
      totals,
    });
    expect(amounts(e.lines)).toEqual({ "604": 100_000, "4456": 19_000, "401": -119_000 });
  });

  it("uses 380 for goods and 381 for raw materials on purchases", () => {
    const base = {
      invoice_number: "A",
      invoice_date: "2026-11-05",
      invoice_type: "purchase" as const,
      counterparty: "F",
      totals,
    };
    expect(buildInvoiceEntry({ ...base, nature: "goods" }).lines[0].account_code).toBe("380");
    expect(buildInvoiceEntry({ ...base, nature: "products" }).lines[0].account_code).toBe("381");
  });

  it("has no TVA line when every line is exempt", () => {
    const exempt = calcInvoiceTotals([
      { description: "X", quantity: 2, unitPrice: 5_000, tvaRateKey: "exempt" },
    ]);
    const e = buildInvoiceEntry({
      invoice_number: "F",
      invoice_date: "2026-11-05",
      invoice_type: "sale",
      nature: "goods",
      counterparty: "C",
      totals: exempt,
    });
    expect(e.lines.map((l) => l.account_code)).toEqual(["411", "700"]);
  });
});

describe("payroll month entry", () => {
  it("sums the slips of a month into one balanced entry", () => {
    const e = buildPayrollMonthEntry(2026, 11, [
      {
        gross_salary: 60_000,
        cnas_employee: 5_400,
        cnas_employer: 15_600,
        irg: 4_000,
        net_salary: 50_600,
      },
      {
        gross_salary: 40_000,
        cnas_employee: 3_600,
        cnas_employer: 10_400,
        irg: 1_000,
        net_salary: 35_400,
      },
    ])!;
    expect(e.entry_date).toBe("2026-11-30");
    expect(e.reference).toBe("PAIE-2026-11");
    expect(amounts(e.lines)).toEqual({
      "631": 100_000,
      "635": 26_000,
      "421": -86_000,
      "431": -35_000,
      "442": -5_000,
    });
    expect(isBalanced(e.lines)).toBe(true);
  });

  it("gives no entry for a month without slips", () => {
    expect(buildPayrollMonthEntry(2026, 2, [])).toBeNull();
  });
});

describe("TVA credit carried from month to month", () => {
  it("lowers the TVA due by the credit brought forward", () => {
    const input = {
      ...MOCK_G50_INPUT(),
      tvaLines: [
        { label: "v", baseHt: 100_000, rateKey: "standard" as const, type: "collectee" as const },
      ],
      payrollLines: [],
      ibsBase: 0,
      previousIbsAnnual: undefined,
    };
    const without = calcG50(input);
    const withCredit = calcG50({ ...input, tvaCreditCarried: 5_000 });
    expect(without.tva.net).toBe(19_000);
    expect(withCredit.tva.creditCarried).toBe(5_000);
    expect(withCredit.tva.net).toBe(14_000);
    expect(withCredit.tva.creditToCarry).toBe(0);
    expect(withCredit.totalDue).toBe(without.totalDue - 5_000);
  });

  it("carries the excess of deductible TVA to the next month", () => {
    const r = calcG50({
      ...MOCK_G50_INPUT(),
      tvaLines: [
        { label: "v", baseHt: 52_631.58, rateKey: "standard", type: "collectee" },
        { label: "a", baseHt: 157_894.74, rateKey: "standard", type: "deductible" },
      ],
      tvaCreditCarried: 5_000,
    });
    expect(r.tva.collectee).toBe(10_000);
    expect(r.tva.deductible).toBe(30_000);
    expect(r.tva.net).toBe(0);
    expect(r.tva.creditToCarry).toBe(25_000);
  });

  it("reads the credit of the previous declaration safely", () => {
    expect(creditFromPrevious(null)).toBe(0);
    expect(creditFromPrevious({})).toBe(0);
    expect(creditFromPrevious({ tva: { creditToCarry: 1234.5 } })).toBe(1234.5);
  });
});

describe("G50 settlement entry", () => {
  it("moves collected and deductible TVA to 44551 when TVA is due", () => {
    const e = buildG50SettlementEntry(2026, 11, {
      collectee: 19_000,
      deductible: 4_000,
      creditCarried: 1_000,
      net: 14_000,
      creditToCarry: 0,
      lines: [],
    })!;
    expect(e.entry_date).toBe("2026-11-30");
    expect(amounts(e.lines)).toEqual({
      "4457": 19_000,
      "4456": -4_000,
      "44567": -1_000,
      "44551": -14_000,
    });
  });

  it("keeps 44567 equal to the credit: +20 000 net when 5 000 is used and 25 000 carried", () => {
    const e = buildG50SettlementEntry(2026, 12, {
      collectee: 10_000,
      deductible: 30_000,
      creditCarried: 5_000,
      net: 0,
      creditToCarry: 25_000,
      lines: [],
    })!;
    expect(e.lines.filter((l) => l.account_code === "44567")).toEqual([
      { account_code: "44567", label: "Crédit de TVA à reporter", debit: 20_000, credit: 0 },
    ]);
    expect(e.lines.find((l) => l.account_code === "44551")).toBeUndefined();
    expect(isBalanced(e.lines)).toBe(true);
  });

  it("gives no entry when there is no TVA at all", () => {
    expect(
      buildG50SettlementEntry(2026, 1, {
        collectee: 0,
        deductible: 0,
        creditCarried: 0,
        net: 0,
        creditToCarry: 0,
        lines: [],
      }),
    ).toBeNull();
  });
});

describe("G50 lines from the month's data", () => {
  const sale = (n: number, rate: "standard" | "reduced") => ({
    invoice_type: "sale",
    totals: calcInvoiceTotals([{ description: "x", quantity: 1, unitPrice: n, tvaRateKey: rate }]),
  });

  it("groups invoices by direction and rate and lists one payroll line per slip", () => {
    const s = deriveG50Sources(
      [
        sale(100_000, "standard"),
        sale(50_000, "standard"),
        sale(20_000, "reduced"),
        {
          invoice_type: "purchase",
          totals: calcInvoiceTotals([
            { description: "y", quantity: 1, unitPrice: 30_000, tvaRateKey: "standard" },
          ]),
        },
      ],
      [{ employee_name: "Amine", matricule: "M1", gross_salary: 60_000, days_worked: 26 }],
    );
    expect(s.tvaLines).toEqual([
      {
        label: "مبيعات الشهر — 19%",
        baseHt: 150_000,
        rateKey: "standard",
        type: "collectee",
        source: "invoices",
      },
      {
        label: "مبيعات الشهر — 9%",
        baseHt: 20_000,
        rateKey: "reduced",
        type: "collectee",
        source: "invoices",
      },
      {
        label: "مشتريات الشهر — 19%",
        baseHt: 30_000,
        rateKey: "standard",
        type: "deductible",
        source: "invoices",
      },
    ]);
    expect(s.invoiceTva).toEqual({ collectee: 30_300, deductible: 5_700 });
    expect(s.payrollLines).toEqual([
      {
        employeeName: "Amine",
        matricule: "M1",
        grossSalary: 60_000,
        daysWorked: 26,
        source: "payroll",
      },
    ]);
  });
  it("keeps the invoices of each line, to know later what was left out", () => {
    const totals = calcInvoiceTotals([
      { description: "a", quantity: 1, unitPrice: 100, tvaRateKey: "standard" },
      { description: "b", quantity: 1, unitPrice: 50, tvaRateKey: "standard" },
    ]);
    const { tvaLines } = deriveG50Sources([{ id: "x", invoice_type: "purchase", totals }], []);
    expect(tvaLines).toMatchObject([{ baseHt: 150, type: "deductible", invoiceIds: ["x"] }]);
  });
  it("a credit note takes away, and never leaves a negative base", () => {
    const of = (amount: number) =>
      calcInvoiceTotals([
        { description: "a", quantity: 1, unitPrice: amount, tvaRateKey: "standard" },
      ]);
    const sale = (amount: number, credit_of?: string) => ({
      id: String(amount),
      invoice_type: "sale",
      credit_of,
      totals: of(amount),
    });
    const some = deriveG50Sources([sale(1000), sale(300, "x")], []);
    expect(some.tvaLines).toMatchObject([{ baseHt: 700, type: "collectee" }]);
    expect(some.invoiceTva).toEqual({ collectee: 133, deductible: 0 });
    const only = deriveG50Sources([sale(300, "x")], []);
    expect(only.tvaLines).toMatchObject([{ baseHt: 300, type: "deductible" }]);
    const entry = buildInvoiceEntry({
      invoice_number: "AV-1",
      invoice_date: "2027-01-05",
      invoice_type: "sale",
      nature: "goods",
      counterparty: "C",
      totals: of(100),
      credit: true,
    });
    expect(amounts(entry.lines)).toEqual({ "411": -119, "700": 100, "4457": 19 });
    expect(isBalanced(entry.lines)).toBe(true);
  });
  it("an asset is owed to its own supplier account, and paid from it", () => {
    const asset = { invoice_number: "M-1", invoice_type: "purchase", counterparty: "S" } as const;
    const totals = calcInvoiceTotals([
      { description: "Machine", quantity: 1, unitPrice: 1000, tvaRateKey: "standard" },
    ]);
    const bought = buildInvoiceEntry({
      ...asset,
      invoice_date: "2027-01-05",
      nature: "equipment",
      totals,
    });
    expect(amounts(bought.lines)).toEqual({ "215": 1000, "4456": 190, "404": -1190 });
    const paid = buildPaymentEntry({
      ...asset,
      nature: "equipment",
      paid_on: "2027-01-06",
      amount: 1190,
      method: "transfer",
    });
    expect(amounts(paid.lines)).toEqual({ "404": 1190, "512": -1190 });
  });
});
