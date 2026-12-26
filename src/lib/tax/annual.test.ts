import { describe, expect, it } from "vitest";
import { taxableResult, yearTax } from "@/lib/tax/annual";

describe("the taxed result", () => {
  it("adds back refused charges, takes out exempt income, then uses old losses", () => {
    expect(
      taxableResult({ result: 1_000_000, added: 120_000, deducted: 20_000, losses: 300_000 }),
    ).toEqual({ before: 1_100_000, lossesUsed: 300_000, taxable: 800_000, toCarry: 0 });
  });
  it("old losses never make a loss, and what is left waits", () => {
    expect(
      taxableResult({ result: 100_000, added: 0, deducted: 0, losses: 250_000 }),
    ).toMatchObject({ taxable: 0, lossesUsed: 100_000, toCarry: 150_000 });
  });
  it("a loss of the year joins the others", () => {
    expect(taxableResult({ result: -80_000, added: 0, deducted: 0, losses: 50_000 })).toMatchObject(
      { taxable: 0, lossesUsed: 0, toCarry: 130_000 },
    );
  });
});

describe("the tax of the year", () => {
  it("IBS at the rate of the activity, less the advances", () => {
    expect(
      yearTax({ taxable: 800_000, person: false, regime: "production", advances: 90_000 }),
    ).toEqual({
      computed: 152_000,
      tax: 152_000,
      atMinimum: false,
      balance: 62_000,
      nextAdvance: 45_600,
    });
  });
  it("10 000 DA at least, even without profit", () => {
    expect(yearTax({ taxable: 0, person: false, regime: "standard", advances: 0 })).toMatchObject({
      tax: 10_000,
      atMinimum: true,
      balance: 10_000,
    });
  });
  it("too much paid in advance gives a credit", () => {
    expect(
      yearTax({ taxable: 100_000, person: false, regime: "standard", advances: 40_000 }).balance,
    ).toBe(-14_000);
  });
  it("a natural person follows the yearly brackets", () => {
    // 240 000 at 0%, 240 000 at 23%, 480 000 at 27%, 40 000 at 30%.
    expect(yearTax({ taxable: 1_000_000, person: true, regime: "standard", advances: 0 }).tax).toBe(
      55_200 + 129_600 + 12_000,
    );
  });
});
