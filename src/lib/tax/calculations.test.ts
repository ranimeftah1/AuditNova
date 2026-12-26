import { describe, expect, it } from "vitest";
import {
  calcG50,
  advanceYear,
  calcAdvance,
  g50Span,
  NEW_COMPANY_BASE,
  calcInvoiceTotals,
  calcIrgFromTaxable,
  calcIrgMonthly,
  calcPayrollLine,
  calcTls,
  calcTvaSummary,
  g50Deadline,
} from "./calculations";
import { MOCK_G50_INPUT } from "./mock-data";

/**
 * Expected values are computed by hand from the texts in force (CIDTA art. 104
 * barème since January 2022, unchanged by LF 2026; IBS art. 150; LF 2024 art. 14
 * and 15 for TAP / taxe locale de solidarité). A failing test here means a rule
 * changed in the code: check it against the law before updating the number.
 */

describe("IRG on salaries (art. 104)", () => {
  it("exempts taxable income up to 30 000 DA", () => {
    expect(calcIrgFromTaxable(20_000)).toBe(0);
    expect(calcIrgFromTaxable(30_000)).toBe(0);
  });

  it("applies the second abatement between 30 001 and 35 000 DA (no jump at 30 000)", () => {
    // 10 010 × 23% = 2 302.3 − 1 000 (min abatement) = 1 302.3 → × 137/51 − 27 925/8
    expect(calcIrgFromTaxable(30_010)).toBeCloseTo(7.71, 2);
    // 12 000 × 23% = 2 760 − 1 104 = 1 656 → 957.85
    expect(calcIrgFromTaxable(32_000)).toBeCloseTo(957.85, 2);
    // joins the normal formula at 35 000: 15 000 × 23% = 3 450 − 1 380 = 2 070
    expect(calcIrgFromTaxable(35_000)).toBeCloseTo(2070, 0);
  });

  it("applies the barème with the 40% abatement capped at 1 500 DA", () => {
    // 4 600 + 14 600 × 27% = 8 542 − 1 500
    expect(calcIrgFromTaxable(54_600)).toBe(7042);
    // 4 600 + 32 800 × 27% = 13 456 − 1 500
    expect(calcIrgFromTaxable(72_800)).toBe(11_956);
    // 4 600 + 10 800 + 20 000 × 30% = 21 400 − 1 500
    expect(calcIrgFromTaxable(100_000)).toBe(19_900);
    // 4 600 + 10 800 + 24 000 + 52 800 + 80 000 × 35% = 120 200 − 1 500
    expect(calcIrgFromTaxable(400_000)).toBe(118_700);
  });

  it("starts from gross salary minus the 9% CNAS employee share", () => {
    expect(calcIrgMonthly(80_000)).toBe(11_956);
    expect(calcIrgMonthly(0)).toBe(0);
  });
});

describe("payslip", () => {
  it("computes CNAS, IRG and net for a gross salary of 80 000 DA", () => {
    const line = calcPayrollLine({ employeeName: "Test", grossSalary: 80_000 });
    expect(line.cnasEmployee).toBe(7200);
    expect(line.cnasEmployer).toBe(20_800);
    expect(line.taxableBase).toBe(72_800);
    expect(line.irg).toBe(11_956);
    expect(line.netSalary).toBe(60_844);
  });
});

describe("TVA", () => {
  it("nets collected against deductible VAT at 19% and 9%", () => {
    const s = calcTvaSummary([
      { label: "Ventes", baseHt: 1_000_000, rateKey: "standard", type: "collectee" },
      { label: "Achats", baseHt: 500_000, rateKey: "reduced", type: "deductible" },
    ]);
    expect(s.collectee).toBe(190_000);
    expect(s.deductible).toBe(45_000);
    expect(s.net).toBe(145_000);
  });
});

describe("advance payments on profit (CIDTA 355 and 356)", () => {
  const g = {
    month: 10,
    ibsRegime: "standard" as const,
    ibsBase: 0,
    previousIbsAnnual: 858_000,
  };
  it("30% of last year's IBS, with the returns filed in March, June and November only", () => {
    const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    expect(months.filter((month) => calcAdvance({ ...g, month }).acompte > 0)).toEqual([2, 5, 10]);
    expect(calcAdvance(g)).toMatchObject({ number: 3, yearTax: 858_000, acompte: 257_400 });
  });
  it("a new company pays on 5% of its capital, at its own rate", () => {
    const base = 1_000_000 * NEW_COMPANY_BASE;
    const at = (ibsRegime: "production" | "construction" | "standard") =>
      calcAdvance({ ...g, previousIbsAnnual: 0, ibsBase: base, ibsRegime }).acompte;
    expect([at("production"), at("construction"), at("standard")]).toEqual([2850, 3450, 3900]);
  });
  it("a natural person pays two, and none goes with a quarterly return", () => {
    expect(calcAdvance({ ...g, advance: "irg" }).acompte).toBe(0);
    expect(calcAdvance({ ...g, advance: "irg", month: 5 })).toMatchObject({
      number: 2,
      acompte: 257_400,
    });
    expect(calcAdvance({ ...g, month: 2, quarterly: true }).acompte).toBe(0);
  });
  it("the first instalment rests on the year before the last one", () => {
    expect(advanceYear(2027, 2)).toBe(2025);
    expect(advanceYear(2027, 5)).toBe(2026);
  });
});

describe("the months of a return", () => {
  it("one month, or the quarter around it", () => {
    expect(g50Span(2026, 1, false)).toMatchObject({
      first: 1,
      last: 1,
      previous: { year: 2025, month: 12 },
    });
    expect(g50Span(2026, 11, true)).toEqual({
      first: 10,
      last: 12,
      quarter: 4,
      previous: { year: 2026, month: 9 },
    });
    expect(g50Span(2026, 3, true).previous).toEqual({ year: 2025, month: 12 });
  });
});

describe("TAP and taxe locale de solidarité (LF 2024)", () => {
  it("applies the local solidarity tax only to mining and pipeline transport", () => {
    expect(calcTls(1_000_000, "none").amount).toBe(0);
    expect(calcTls(1_000_000, "mining").amount).toBe(15_000);
    expect(calcTls(1_000_000, "pipeline").amount).toBe(30_000);
  });

  it("never adds TAP to a G50", () => {
    const r = calcG50(MOCK_G50_INPUT());
    expect(r).not.toHaveProperty("tap");
    expect(r.totalDue).toBeCloseTo(
      Math.max(0, r.tva.net) + r.payroll.totalIrg + r.tls.amount + r.ibs.acompte,
      2,
    );
  });
});

describe("G50", () => {
  it("is due on the 20th of the following month, whatever the time zone", () => {
    expect(g50Deadline(2026, 12)).toBe("2027-01-20");
    expect(g50Deadline(2026, 3)).toBe("2026-04-20");
  });

  it("adds the local solidarity tax to the total only when it applies", () => {
    const base = MOCK_G50_INPUT();
    const none = calcG50(base);
    const pipeline = calcG50({ ...base, tlsActivity: "pipeline", tlsBase: 2_000_000 });
    expect(pipeline.totalDue - none.totalDue).toBeCloseTo(60_000, 2);
  });

  it("ignores empty lines", () => {
    const r = calcG50({
      ...MOCK_G50_INPUT(),
      tvaLines: [{ label: "", baseHt: 0, rateKey: "standard", type: "collectee" }],
      payrollLines: [{ employeeName: "  ", grossSalary: 50_000 }],
    });
    expect(r.tva.lines).toHaveLength(0);
    expect(r.payroll.lines).toHaveLength(0);
  });
});

describe("invoices", () => {
  it("totals lines", () => {
    const inv = calcInvoiceTotals([
      { description: "A", quantity: 2, unitPrice: 10_000, tvaRateKey: "standard" },
      { description: "B", quantity: 1, unitPrice: 5_000, tvaRateKey: "reduced" },
    ]);
    expect(inv.totalHt).toBe(25_000);
    expect(inv.totalTva).toBe(4250);
    expect(inv.totalTtc).toBe(29_250);
  });
});
