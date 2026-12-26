import { describe, expect, it } from "vitest";
import { deadlinesFor, deadlineState, isRestDay, type TaxProfile } from "@/lib/tax/deadlines";
import { balanceSheet, incomeStatement, stockEntry } from "@/lib/tax/statements";

const sarl: TaxProfile = { form: "sarl", regime: "real", workers: 12 };
const shop: TaxProfile = { form: "person", regime: "ifu", workers: 0 };
const on = (p: TaxProfile, from: string, to: string) =>
  deadlinesFor(p, from, to).map((d) => `${d.due} ${d.key}`);

describe("deadlines", () => {
  it("a SARL with twelve workers at the turn of the year", () => {
    expect(on(sarl, "2026-12-20", "2027-02-20")).toEqual([
      "2026-12-20 g50-2026-11",
      "2026-12-30 cnas-2026-11",
      "2027-01-20 g50-2026-12",
      "2027-01-30 cnas-2026-12",
      "2027-01-30 das-2026",
      "2027-02-20 g50-2027-01",
    ]);
  });
  it("its spring: annual return, advance payments and settlement", () => {
    const keys = on(sarl, "2027-03-01", "2027-07-31");
    for (const k of [
      "2027-03-20 ibs-2027-1",
      "2027-04-30 g4-2026",
      "2027-04-30 g29-2026",
      "2027-05-20 solde-2026",
      "2027-06-20 ibs-2027-2",
      "2027-06-30 agm-2026",
      "2027-06-30 casnos-2027",
      "2027-07-31 cnrc-2026",
    ]) {
      expect(keys).toContain(k);
    }
  });
  it("a flat-rate shop has no monthly return", () => {
    expect(on(shop, "2027-01-01", "2027-12-31")).toEqual([
      "2027-01-20 g12bis-2026",
      "2027-06-30 casnos-2027",
      "2027-06-30 g12-2027",
      "2027-09-15 ifu2-2027",
      "2027-12-15 ifu3-2027",
    ]);
  });
  it("fewer than ten workers: social security by quarter", () => {
    const keys = on({ ...shop, workers: 4 }, "2027-04-01", "2027-05-31");
    expect(keys).toEqual(["2027-04-20 g50t-2027-1", "2027-04-30 cnast-2027-1"]);
  });
  it("January's contributions are due thirty days after its last day", () => {
    expect(on(sarl, "2027-03-01", "2027-03-05")).toEqual(["2027-03-02 cnas-2027-01"]);
  });
  it("says nothing about a company that has not told its regime", () => {
    expect(on({ form: null, regime: null, workers: 0 }, "2027-01-01", "2027-12-31")).toEqual([]);
  });
  it("has one key for each date, in the form the database accepts", () => {
    for (const p of [
      sarl,
      shop,
      { form: "person", regime: "simplified", workers: 3 } as TaxProfile,
    ]) {
      const keys = deadlinesFor(p, "2026-01-01", "2027-12-31").map((d) => d.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const k of keys) expect(k).toMatch(/^[a-z0-9-]{3,40}$/);
    }
  });
  it("states and days off", () => {
    expect(deadlineState("2026-12-20", false, "2026-12-26")).toBe("late");
    expect(deadlineState("2026-12-20", true, "2026-12-26")).toBe("done");
    expect(deadlineState("2026-12-30", false, "2026-12-26")).toBe("soon");
    expect(deadlineState("2027-01-20", false, "2026-12-26")).toBe("later");
    // 20 November 2026 is a Friday, 20 December a Sunday.
    expect(isRestDay("2026-11-20")).toBe(true);
    expect(isRestDay("2026-12-20")).toBe(false);
  });
});

describe("statements", () => {
  // Sales 500 000, purchases of goods 300 000, wages 100 000 + 26 000, half collected.
  const rows = [
    { account_code: "411", debit: 595_000, credit: 300_000 },
    { account_code: "700", debit: 0, credit: 500_000 },
    { account_code: "4457", debit: 0, credit: 95_000 },
    { account_code: "380", debit: 300_000, credit: 0 },
    { account_code: "4456", debit: 57_000, credit: 0 },
    { account_code: "401", debit: 0, credit: 357_000 },
    { account_code: "631", debit: 100_000, credit: 0 },
    { account_code: "635", debit: 26_000, credit: 0 },
    { account_code: "421", debit: 0, credit: 82_000 },
    { account_code: "431", debit: 0, credit: 35_000 },
    { account_code: "442", debit: 0, credit: 9_000 },
    { account_code: "512", debit: 300_000, credit: 0 },
  ];
  it("purchases wait for the stock count before they count in the result", () => {
    const r = incomeStatement(rows);
    expect(r.net).toBe(374_000);
    expect(r.pendingPurchases).toBe(300_000);
  });
  it("the stock count gives the cost of what was sold, and balances", () => {
    const lines = stockEntry(rows, { goods: 60_000, materials: 0 });
    const d = lines.reduce((s, l) => s + l.debit, 0);
    const c = lines.reduce((s, l) => s + l.credit, 0);
    expect(d).toBe(c);
    const after = incomeStatement([...rows, ...lines]);
    expect(after.net).toBe(134_000);
    expect(after.pendingPurchases).toBe(0);
    const b = balanceSheet([...rows, ...lines]);
    expect(b.assets.find((x) => x.key === "stock")?.amount).toBe(60_000);
    expect(b.totalAssets).toBe(b.totalSources);
  });
  it("the next month starts from the stock counted before", () => {
    const first = stockEntry(rows, { goods: 60_000, materials: 0 });
    const next = [...rows, ...first, { account_code: "380", debit: 40_000, credit: 0 }];
    const lines = stockEntry(next, { goods: 30_000, materials: 0 });
    // 60 000 at the start, 40 000 bought, 30 000 left: 70 000 used.
    expect(lines.find((l) => l.account_code === "600")?.debit).toBe(70_000);
  });
  it("refuses a stock worth more than what was there", () => {
    expect(() => stockEntry(rows, { goods: 400_000, materials: 0 })).toThrow("المخزون");
  });
});
