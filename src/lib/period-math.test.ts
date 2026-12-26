import { describe, expect, it } from "vitest";
import { growthOf, maturityOf, monthsOf } from "@/lib/period-math";

const quarter = {
  period_start: "2026-01-01",
  period_end: "2026-03-31",
  revenue_dzd: 900_000,
  cogs_dzd: 300_000,
  opex_dzd: 900_000,
  ebitda_dzd: -300_000,
  cash_dzd: 600_000,
  customers_count: 30,
};
const year = {
  period_start: "2025-01-01",
  period_end: "2025-12-31",
  revenue_dzd: 2_400_000,
  cogs_dzd: 600_000,
  opex_dzd: 1_200_000,
  ebitda_dzd: 600_000,
  cash_dzd: 900_000,
  assets_dzd: 2_000_000,
  liabilities_dzd: 500_000,
};

describe("figures of a period", () => {
  it("knows how long a period is", () => {
    expect(monthsOf({ period_start: "2026-02-01", period_end: "2026-02-28" })).toBe(1);
    expect(monthsOf(quarter)).toBe(3);
    expect(monthsOf(year)).toBe(12);
    expect(monthsOf({ period_start: null, period_end: "2025-12-31" })).toBe(12);
  });

  it("compares a quarter with a year by the month", () => {
    const g = growthOf([quarter, year]);
    // 900 000 in three months is 300 000 a month, against 200 000 the year before.
    expect(g.revenue).toBe(300_000);
    expect(g.growthRate).toBe(50);
    expect(g.spending).toBe(400_000);
    expect(g.loss).toBe(100_000);
    expect(g.runwayMonths).toBe(6);
    expect(g.coverMonths).toBe(1.5);
    expect(g.revenuePerCustomer).toBe(10_000);
  });

  it("has no end date for the cash when revenue covers the spending", () => {
    const g = growthOf([year]);
    expect(g.loss).toBe(0);
    expect(g.runwayMonths).toBeNull();
    expect(g.coverMonths).toBe(6);
    expect(g.growthRate).toBeNull();
  });

  it("says nothing without a period", () => {
    expect(growthOf([]).hasData).toBe(false);
    expect(maturityOf([], null).total).toBeNull();
  });
});

describe("maturity", () => {
  it("leaves out what cannot be computed", () => {
    const { items, total } = maturityOf([year], { legal_name: "x", nif: "1", rc: "2" });
    const score = Object.fromEntries(items.map((i) => [i.key, i.score]));
    // EBITDA is 25% of revenue, six months of cash, debt is a quarter of the assets, half the card.
    expect(score).toEqual({ margin: 100, cash: 100, debt: 75, growth: null, card: 50 });
    expect(total).toBe(81);
  });
});
