import { describe, expect, it } from "vitest";
import {
  digestLines,
  digestOf,
  isEmptyDigest,
  type DigestInput,
  type DigestRow,
} from "@/lib/file-digest";

const row = (p: Partial<DigestRow> & { ht?: number; tva?: number } = {}): DigestRow => ({
  id: "i1",
  invoice_type: "sale",
  invoice_date: "2026-11-10",
  due_date: null,
  nature: "goods",
  seller_name: "SECRET-SELLER",
  buyer_name: "SECRET-BUYER",
  totals: { totalHt: p.ht ?? 100, totalTva: p.tva ?? 19, totalTtc: (p.ht ?? 100) + (p.tva ?? 19) },
  ...p,
});
const input = (p: Partial<DigestInput> = {}): DigestInput => ({
  today: "2026-12-26",
  company: { legal_form: "sarl", tax_regime: "real", employees_count: 3, capital_dzd: 100_000 },
  invoices: [row()],
  payments: [],
  slips: [],
  books: null,
  deadlines: [],
  ...p,
});

describe("the figures that go with a question", () => {
  it("hold no name, whoever it belongs to", () => {
    const d = digestOf(
      input({
        invoices: [
          row(),
          row({ id: "i2", invoice_type: "purchase", nature: "rent", due_date: "2026-12-01" }),
          row({ id: "i3", buyer_name: "SECRET-OTHER", ht: 300 }),
        ],
        slips: [
          { period_year: 2026, period_month: 11, gross_salary: 50_000, cnas_employer: 13_000 },
        ],
        books: { net: 1000, cash: -50, pending: 20 },
        deadlines: [{ title: "G50 شهر {{v0}}", vars: { v0: "11" }, due: "2026-12-20", late: true }],
      }),
    );
    expect(JSON.stringify(d) + digestLines(d).join("\n")).not.toContain("SECRET");
    expect(JSON.stringify(d)).not.toContain("i2");
    expect(d.biggest).toBe(75);
  });
  it("adds up by month, and by kind for what was bought", () => {
    const d = digestOf(
      input({
        invoices: [
          row({ ht: 1000, tva: 190 }),
          row({ id: "b", ht: 500, tva: 95, invoice_date: "2026-11-30" }),
          row({ id: "c", invoice_type: "purchase", nature: "rent", ht: 200, tva: 38 }),
        ],
      }),
    );
    expect(d.months).toEqual([
      { month: "2026-11", sales: 1500, purchases: 200, collected: 285, deducted: 38 },
    ]);
    expect(d.kinds).toEqual([{ name: "كراء", ht: 200 }]);
  });
  it("keeps an old unpaid invoice among the debts, and out of the year", () => {
    const d = digestOf(
      input({
        invoices: [row({ invoice_date: "2025-06-01", due_date: "2025-07-01" })],
        payments: [{ invoice_id: "i1", amount_dzd: 19 }],
      }),
    );
    expect(d.months).toEqual([]);
    expect(d.customers).toEqual({ left: 100, count: 1, late: 100, lateCount: 1 });
  });
  it("an empty file says so", () => {
    expect(isEmptyDigest(digestOf(input({ invoices: [] })))).toBe(true);
    expect(isEmptyDigest(digestOf(input()))).toBe(false);
  });
  it("writes whole sentences, without a placeholder left", () => {
    const lines = digestLines(digestOf(input())).join("\n");
    expect(lines).toContain("SARL");
    expect(lines).not.toMatch(/\{\{|undefined|NaN/);
  });
});
