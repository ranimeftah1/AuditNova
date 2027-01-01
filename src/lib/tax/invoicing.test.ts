import { describe, expect, it } from "vitest";
import { calcInvoiceTotals, stampDuty } from "@/lib/tax/calculations";
import { viewsOf, type Invoice, type Payment } from "@/components/invoices/model";
import { ageing, nextInvoiceNumber, paymentState } from "@/lib/tax/invoicing";
import { amountInArabic, amountInFrench, arabicWords, frenchWords } from "@/lib/tax/words";
import { calcIfu, ifuAdjustment, ifuOf } from "@/lib/tax/ifu";

describe("stamp duty on cash", () => {
  it("uses the rate of its bracket on the whole amount", () => {
    expect(stampDuty(300)).toBe(0);
    expect(stampDuty(301)).toBe(5);
    expect(stampDuty(12_000)).toBe(120);
    expect(stampDuty(30_000)).toBe(300);
    // 50 000 DA: 500 hundreds at 1.50 DA.
    expect(stampDuty(50_000)).toBe(750);
    expect(stampDuty(50_050)).toBe(751.5);
    expect(stampDuty(119_000)).toBe(2380);
  });
  it("stops at 10 000 DA from 1 January 2027, and not before", () => {
    expect(stampDuty(499_950)).toBe(10_000);
    expect(stampDuty(900_000)).toBe(10_000);
    expect(stampDuty(900_000, "2027-01-01")).toBe(10_000);
    expect(stampDuty(900_000, "2026-12-31")).toBe(18_000);
  });
});

describe("invoice numbers", () => {
  it("counts up and keeps the zeros", () => {
    expect(nextInvoiceNumber(null, 2026)).toBe("2026-0001");
    expect(nextInvoiceNumber("2026-0009", 2026)).toBe("2026-0010");
    expect(nextInvoiceNumber("F/2026/099", 2026)).toBe("F/2026/100");
    expect(nextInvoiceNumber("FAC-123456", 2026)).toBe("FAC-123457");
    expect(nextInvoiceNumber("A-0999", 2026)).toBe("A-1000");
  });
  it("starts again with a new year when the number carries it", () => {
    expect(nextInvoiceNumber("2026-0140", 2027)).toBe("2027-0001");
    expect(nextInvoiceNumber("F 2026/12", 2027)).toBe("F 2027/01");
    expect(nextInvoiceNumber("no digits", 2027)).toBe("2027-0001");
  });
});

describe("what is still owed", () => {
  const invoice = { total: 119_000, due: "2026-11-30" };
  it("paid, partly paid, open or late", () => {
    expect(paymentState(invoice, 119_000, "2026-12-26").state).toBe("paid");
    expect(paymentState(invoice, 19_000, "2026-11-30")).toEqual({
      state: "partial",
      left: 100_000,
      lateDays: 0,
    });
    expect(paymentState(invoice, 0, "2026-11-01").state).toBe("open");
    expect(paymentState(invoice, 19_000, "2026-12-26")).toEqual({
      state: "late",
      left: 100_000,
      lateDays: 26,
    });
    expect(paymentState({ total: 100, due: null }, 0, "2030-01-01").state).toBe("open");
  });
  it("sorted by age, with nothing lost", () => {
    const rows = [0, 1, 30, 31, 60, 61, 90, 91, 400].map((lateDays) => ({ left: 10, lateDays }));
    const a = ageing(rows);
    expect(a).toEqual({ not_due: 10, to30: 20, to60: 20, to90: 20, over90: 20 });
  });
});

describe("amounts in letters", () => {
  it("French", () => {
    const cases: [number, string][] = [
      [0, "zéro"],
      [21, "vingt et un"],
      [71, "soixante et onze"],
      [80, "quatre-vingts"],
      [81, "quatre-vingt-un"],
      [96, "quatre-vingt-seize"],
      [200, "deux cents"],
      [203, "deux cent trois"],
      [1_000, "mille"],
      [80_000, "quatre-vingt mille"],
      [200_000, "deux cent mille"],
      [1_234_567, "un million deux cent trente-quatre mille cinq cent soixante-sept"],
      [200_000_000, "deux cents millions"],
    ];
    for (const [n, words] of cases) expect(frenchWords(n), String(n)).toBe(words);
    expect(amountInFrench(119_000.5)).toBe(
      "cent dix-neuf mille dinars algériens et cinquante centimes",
    );
    expect(amountInFrench(2_000_000)).toBe("deux millions de dinars algériens");
    expect(amountInFrench(1)).toBe("un dinar algérien");
  });
  it("Arabic", () => {
    const cases: [number, string][] = [
      [11, "أحد عشر"],
      [25, "خمسة وعشرون"],
      [215, "مائتان وخمسة عشر"],
      [1_000, "ألف"],
      [2_000, "ألفان"],
      [3_000, "ثلاثة آلاف"],
      [11_900, "أحد عشر ألفاً وتسعمائة"],
      [119_000, "مائة وتسعة عشر ألفاً"],
      [200_000, "مائتا ألف"],
      [1_234_567, "مليون ومائتان وأربعة وثلاثون ألفاً وخمسمائة وسبعة وستون"],
    ];
    for (const [n, words] of cases) expect(arabicWords(n), String(n)).toBe(words);
    expect(amountInArabic(119_000.5)).toBe("مائة وتسعة عشر ألفاً دينار جزائري وخمسون سنتيم");
  });
});

describe("the flat-rate tax", () => {
  it("adds both activities and splits the payment", () => {
    const r = ifuOf({ goods: 2_000_000, services: 1_000_000 });
    expect(r.computed).toBe(220_000);
    expect(r.instalments.map((i) => i.amount)).toEqual([110_000, 55_000, 55_000]);
    expect(r.overCeiling).toBe(false);
  });
  it("never less than the minimum, paid at once", () => {
    const r = ifuOf({ goods: 100_000, services: 0 });
    expect(r).toMatchObject({ computed: 5_000, due: 30_000, atMinimum: true });
    expect(r.instalments).toEqual([{ key: "june", amount: 30_000 }]);
    expect(ifuOf({ goods: 0, services: 500_000 }, true).due).toBe(10_000);
  });
  it("sees a turnover over the ceiling", () => {
    expect(ifuOf({ goods: 7_000_000, services: 1_100_000 }).overCeiling).toBe(true);
    expect(ifuOf({ goods: 0, services: 5_100_000 }, true).overCeiling).toBe(true);
  });
  it("the January return pays the difference only", () => {
    const up = ifuAdjustment({ goods: 2_000_000, services: 0 }, { goods: 3_000_000, services: 0 });
    expect(up.extra).toBe(50_000);
    const down = ifuAdjustment(
      { goods: 2_000_000, services: 0 },
      { goods: 1_000_000, services: 0 },
    );
    expect(down.extra).toBe(0);
    // Both under the minimum: it was paid already.
    expect(ifuAdjustment({ goods: 0, services: 0 }, { goods: 200_000, services: 0 }).extra).toBe(0);
  });
  it("one activity gives the same as before", () => {
    expect(calcIfu(1_000_000, "services")).toMatchObject({ rate: 0.12, due: 120_000 });
    expect(calcIfu(4_000_000, "auto")).toMatchObject({ rate: 0.005, due: 20_000 });
  });
  it("a purchase above one million paid in cash keeps its TVA as a cost (CTCA 30)", () => {
    const line = {
      description: "x",
      quantity: 1,
      unitPrice: 900_000,
      tvaRateKey: "standard",
    } as const;
    const of = (o: object, price = 900_000) =>
      calcInvoiceTotals([{ ...line, unitPrice: price }], o).vatLost;
    expect(of({ purchase: true, cash: true })).toBe(true);
    expect(of({ purchase: true, cash: false })).toBeUndefined();
    expect(of({ purchase: false, cash: true })).toBeUndefined();
    expect(of({ purchase: true, cash: true }, 840_000)).toBeUndefined();
  });
  it("a credit note lowers what its invoice still asks for, and shows what is owed back", () => {
    const row = (id: string, ttc: number, credit_of: string | null = null) =>
      ({
        id,
        credit_of,
        invoice_type: "sale",
        due_date: null,
        totals: { totalTtc: ttc },
      }) as unknown as Invoice;
    const paid = [{ id: "p", invoice_id: "a", amount_dzd: 900 }] as unknown as Payment[];
    const [a, credit] = viewsOf([row("a", 1000), row("c", 300, "a")], paid, "2027-01-02");
    expect(a).toMatchObject({ total: 1000, credited: 300, left: 0, back: 200, state: "paid" });
    expect(credit).toMatchObject({ total: -300, left: 0, back: 0 });
    const [b] = viewsOf([row("a", 1000), row("c", 300, "a")], [], "2027-01-02");
    expect(b).toMatchObject({ left: 700, state: "open" });
  });
});
