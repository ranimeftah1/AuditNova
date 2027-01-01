import { describe, expect, it } from "vitest";
import {
  omittedLines,
  reviewG50,
  seriesGaps,
  type ReviewFacts,
  type ReviewInvoice,
  type ReviewReturn,
} from "@/lib/tax/g50-review";

const buy = (p: Partial<ReviewInvoice> = {}): ReviewInvoice => ({
  number: "F-1",
  type: "purchase",
  date: "2026-12-05",
  party: "SARL Fournil",
  nif: "000912345678901",
  rc: "09/00-123",
  address: "Blida",
  method: "transfer",
  ht: 100_000,
  tva: 19_000,
  ttc: 119_000,
  exempt: 0,
  vatLost: false,
  ...p,
});
const facts = (p: Partial<ReviewFacts> = {}): ReviewFacts => ({
  vat: true,
  card: { nif: true, workers: 0 },
  invoices: [buy()],
  earlier: [],
  saleNumbers: [],
  slips: 0,
  before: [],
  previous: { saved: true, invoices: 3 },
  omitted: [],
  due: "2027-01-20",
  today: "2027-01-02",
  ...p,
});
const ret = (p: Partial<ReviewReturn> = {}): ReviewReturn => ({
  collected: 50_000,
  creditCarried: 0,
  creditExpected: 0,
  advance: { number: 0, yearTax: 0 },
  ...p,
});
const ids = (f: Partial<ReviewFacts>, r: Partial<ReviewReturn> = {}) =>
  reviewG50(facts(f), ret(r)).map((x) => x.id);

describe("the second look at a G50", () => {
  it("has nothing to say about a clean month", () => {
    expect(ids({})).toEqual([]);
  });
  it("names the supplier whose identity is incomplete, and what is missing", () => {
    const [x] = reviewG50(facts({ invoices: [buy({ nif: " ", rc: null })] }), ret());
    expect(x).toMatchObject({ id: "supplier", level: "fix" });
    expect(x.papers).toEqual(["F-1, SARL Fournil: NIF, RC"]);
  });
  it("asks nothing of a purchase without TVA, or of a flat-rate company", () => {
    expect(ids({ invoices: [buy({ nif: null, tva: 0 })] })).toEqual([]);
    expect(ids({ vat: false, invoices: [buy({ nif: null, vatLost: true })] })).toEqual([]);
  });
  it("cash above one million only, and not when the TVA is already a cost", () => {
    expect(ids({ invoices: [buy({ method: "cash", ttc: 1_000_000 })] })).toEqual([]);
    expect(ids({ invoices: [buy({ method: "cash", ttc: 1_190_000 })] })).toEqual(["cash"]);
    expect(ids({ invoices: [buy({ method: "cash", ttc: 1_190_000, vatLost: true })] })).toEqual([]);
    expect(ids({ invoices: [buy({ method: "cheque", ttc: 5_000_000 })] })).toEqual([]);
  });
  it("sees the same paper twice, in the month or before, however it is written", () => {
    expect(ids({ invoices: [buy(), buy({ number: "f1", party: "sarl FOURNIL" })] })).toEqual([
      "twice",
    ]);
    expect(ids({ earlier: [{ number: "F 1", party: "SARL Fournil" }] })).toEqual(["twice"]);
    expect(ids({ earlier: [{ number: "F 1", party: "Autre" }] })).toEqual([]);
  });
  it("finds the holes of a series and leaves another numbering alone", () => {
    expect(seriesGaps(["2026-0001", "2026-0002", "2026-0005"])).toEqual(["2026-0003", "2026-0004"]);
    expect(seriesGaps(["A1", "A3", "B7", "sans numéro"])).toEqual(["A2"]);
    expect(seriesGaps(["10", "900"])).toEqual([]);
    expect(seriesGaps(["3", "1", "2", "2"])).toEqual([]);
  });
  it("asks for last year's tax in a month of advance", () => {
    expect(ids({}, { advance: { number: 1, yearTax: 0 } })).toEqual(["advance"]);
    expect(ids({}, { advance: { number: 1, yearTax: 90_000 } })).toEqual([]);
  });
  it("compares with the months before only when there are two of them", () => {
    expect(ids({ before: [400_000] })).toEqual([]);
    expect(ids({ before: [400_000, 300_000, 0] })).toEqual(["jump"]);
    expect(ids({ before: [60_000, 50_000] })).toEqual([]);
  });
  it("puts what is wrong before what needs a look", () => {
    const found = reviewG50(
      facts({ card: { nif: false, workers: 4 }, previous: { saved: false, invoices: 2 } }),
      ret({ creditCarried: 10 }),
    );
    expect(found.map((x) => x.level)).toEqual(["fix", "check", "check", "check"]);
  });
  it("adds up the TVA left out by rate, without the exempt part", () => {
    const f = facts({
      omitted: [
        { id: "a", number: "1", party: "A", bases: [{ rateKey: "standard", ht: 100 }] },
        {
          id: "b",
          number: "2",
          party: "B",
          bases: [
            { rateKey: "standard", ht: 50 },
            { rateKey: "reduced", ht: 30 },
            { rateKey: "exempt", ht: 9 },
          ],
        },
      ],
    });
    expect(reviewG50(f, ret()).map((x) => x.id)).toEqual(["omitted"]);
    expect(omittedLines(f)).toEqual([
      { rateKey: "standard", baseHt: 150, invoiceIds: ["a", "b"] },
      { rateKey: "reduced", baseHt: 30, invoiceIds: ["b"] },
    ]);
  });
});
