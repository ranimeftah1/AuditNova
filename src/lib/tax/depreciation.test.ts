import { describe, expect, it } from "vitest";
import { assetYear, depreciationEntry, inYear, type Asset } from "@/lib/tax/depreciation";
import { isBalanced } from "@/lib/tax/journal";

const van: Asset = {
  account: "218",
  in_service: "2026-01-01",
  cost_dzd: 2_000_000,
  years: 5,
  out_on: null,
};

describe("the cost of an asset, year by year", () => {
  it("is the same for whole years, and adds up to the cost", () => {
    const years = [2026, 2027, 2028, 2029, 2030].map((y) => assetYear(van, y).charge);
    for (const c of years) expect(Math.abs(c - 400_000)).toBeLessThan(1000);
    expect(years.reduce((a, b) => a + b, 0)).toBeCloseTo(2_000_000, 2);
    expect(assetYear(van, 2031)).toEqual({ charge: 0, counted: 2_000_000, net: 0 });
  });
  it("counts from the day it is used", () => {
    const late = { ...van, in_service: "2026-07-02" };
    const first = assetYear(late, 2026).charge;
    expect(Math.abs(first - 200_000)).toBeLessThan(1500);
    const all = [2026, 2027, 2028, 2029, 2030, 2031].map((y) => assetYear(late, y).charge);
    expect(all.reduce((a, b) => a + b, 0)).toBeCloseTo(2_000_000, 2);
    expect(assetYear(late, 2025)).toEqual({ charge: 0, counted: 0, net: 2_000_000 });
  });
  it("stops the day it leaves, and land never starts", () => {
    const sold = { ...van, out_on: "2027-12-31" };
    expect(assetYear(sold, 2028).charge).toBe(0);
    expect(inYear(sold, 2027)).toBe(true);
    expect(inYear(sold, 2028)).toBe(false);
    expect(assetYear({ ...van, account: "211", years: null }, 2026).charge).toBe(0);
  });
  it("writes one balanced entry, an account for each kind", () => {
    const e = depreciationEntry([van, { ...van, account: "215", years: 10 }, van], 2026)!;
    expect(isBalanced(e.lines)).toBe(true);
    expect(e.lines.map((l) => l.account_code)).toEqual(["681", "2815", "2818"]);
    expect(e.entry_date).toBe("2026-12-31");
    expect(depreciationEntry([], 2026)).toBeNull();
  });
});
