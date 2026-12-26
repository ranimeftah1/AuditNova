import { describe, expect, it } from "vitest";
import { parseAmount } from "@/components/memo/NumberInput";
import { computeFinancialPlan, emptyFinancialPlan, fillEmptyPlan } from "./financial-plan";

const invest = (amounts: [number, number, number, number, number]) => ({
  id: "i",
  designation: "فرن",
  functionality: "",
  unitPrice: 0,
  amounts,
});

describe("computeFinancialPlan", () => {
  it("stops charging an asset once its life is over", () => {
    const plan = {
      ...emptyFinancialPlan(),
      depreciationYears: 3,
      investments: [invest([900, 0, 0, 300, 0])],
    };
    expect(computeFinancialPlan(plan).years.map((y) => y.depreciation)).toEqual([
      300, 300, 300, 100, 100,
    ]);
  });
  it("never charges more than was spent", () => {
    for (const depreciationYears of [1, 2, 3, 4, 5]) {
      const plan = {
        ...emptyFinancialPlan(),
        depreciationYears,
        investments: [invest([1000, 0, 0, 0, 0])],
      };
      const charged = computeFinancialPlan(plan).years.reduce((s, y) => s + y.depreciation, 0);
      expect(charged).toBeCloseTo(1000);
    }
  });
});

describe("fillEmptyPlan", () => {
  it("fills blank tables and leaves the member's own alone", () => {
    const mine = { ...emptyFinancialPlan(), sellingPrice: 45 };
    mine.products = [{ id: "a", designation: "خبز", quantities: [1, 0, 0, 0, 0], unitPrice: 40 }];
    const theirs = {
      ...emptyFinancialPlan(),
      sellingPrice: 99,
      investments: [invest([5, 0, 0, 0, 0])],
    };
    const out = fillEmptyPlan(mine, theirs);
    expect(out.products).toBe(mine.products);
    expect(out.sellingPrice).toBe(45);
    expect(out.investments).toBe(theirs.investments);
  });
});

describe("parseAmount", () => {
  it("reads the ways amounts are written here", () => {
    const cases: [string, number][] = [
      ["8 400 000", 8_400_000],
      ["8.400.000", 8_400_000],
      ["8,400,000", 8_400_000],
      ["45,5", 45.5],
      ["45.50", 45.5],
      ["٣٥٠ ٠٠٠", 350_000],
      ["1.500", 1500],
      ["", 0],
      ["abc", 0],
    ];
    for (const [raw, n] of cases) expect(parseAmount(raw), raw).toBe(n);
  });
});
