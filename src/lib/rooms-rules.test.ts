import { describe, expect, it } from "vitest";
import { calcG50, type G50Input } from "@/lib/tax/calculations";
import { buildMinutes, canInvite, liveG50Input, sameG50 } from "./rooms-rules";

const CO = "company";
const ACC = "accountant";
const INV = "investor";

describe("liveG50Input", () => {
  const sources = {
    tvaLines: [
      { label: "مبيعات", baseHt: 1000, rateKey: "standard", type: "collectee", source: "invoices" },
    ],
    payrollLines: [{ employeeName: "هاجر", grossSalary: 60000, source: "payroll" }],
  } as Pick<G50Input, "tvaLines" | "payrollLines">;

  it("uses the month's invoices and payslips when nothing is saved", () => {
    const input = liveG50Input({ year: 2026, month: 12, saved: null, sources, credit: 50 });
    expect(input.tvaLines).toEqual(sources.tvaLines);
    expect(input.payrollLines).toEqual(sources.payrollLines);
    expect(input.tvaCreditCarried).toBe(50);
    expect(calcG50(input).tva.net).toBe(140);
  });

  it("keeps manual lines, IBS and the saved credit, and replaces the lines that came from data", () => {
    const saved: G50Input = {
      year: 2026,
      month: 12,
      tvaLines: [
        { label: "قديم", baseHt: 1, rateKey: "standard", type: "collectee", source: "invoices" },
        { label: "يدوي", baseHt: 200, rateKey: "reduced", type: "deductible", source: "manual" },
      ],
      payrollLines: [{ employeeName: "عون", grossSalary: 30000, source: "manual" }],
      tlsActivity: "none",
      tlsBase: 0,
      ibsRegime: "production",
      ibsBase: 0,
      previousIbsAnnual: 12000,
      tvaCreditCarried: 10,
    };
    const input = liveG50Input({ year: 2026, month: 12, saved, sources, credit: 50 });
    expect(input.tvaLines.map((l) => l.label)).toEqual(["مبيعات", "يدوي"]);
    expect(input.payrollLines.map((l) => l.employeeName)).toEqual(["هاجر", "عون"]);
    expect(input.previousIbsAnnual).toBe(12000);
    expect(input.ibsRegime).toBe("production");
    expect(input.tvaCreditCarried).toBe(10);
  });
});

describe("sameG50", () => {
  const input = liveG50Input({
    year: 2026,
    month: 12,
    saved: null,
    sources: { tvaLines: [], payrollLines: [] },
    credit: 0,
  });
  it("is true for the same figures, false after a change or with nothing saved", () => {
    const a = calcG50(input);
    expect(sameG50(a, calcG50(input))).toBe(true);
    const b = calcG50({
      ...input,
      tvaLines: [{ label: "x", baseHt: 100, rateKey: "standard", type: "collectee" }],
    });
    expect(sameG50(a, b)).toBe(false);
    expect(sameG50(null, b)).toBe(false);
  });
  it("sees a change that leaves the total at zero", () => {
    const b = calcG50({
      ...input,
      tvaLines: [{ label: "x", baseHt: 100, rateKey: "standard", type: "deductible" }],
    });
    expect(b.totalDue).toBe(0);
    expect(sameG50(calcG50(input), b)).toBe(false);
  });
});

describe("canInvite", () => {
  const file = { created_by: ACC, file_owner_id: CO, status: "open" };
  it("lets the company bring anyone to its own file", () => {
    expect(canInvite({ me: CO, target: INV, room: file })).toBe(true);
  });
  it("lets the accountant bring only the company", () => {
    expect(canInvite({ me: ACC, target: CO, room: file })).toBe(true);
    expect(canInvite({ me: ACC, target: INV, room: file })).toBe(false);
  });
  it("lets only the host invite to a room without a file", () => {
    const room = { created_by: INV, file_owner_id: null, status: "open" };
    expect(canInvite({ me: INV, target: CO, room })).toBe(true);
    expect(canInvite({ me: CO, target: ACC, room })).toBe(false);
  });
  it("refuses invited guests, oneself, and closed rooms", () => {
    expect(canInvite({ me: INV, target: ACC, room: file })).toBe(false);
    expect(canInvite({ me: CO, target: CO, room: file })).toBe(false);
    expect(canInvite({ me: CO, target: INV, room: { ...file, status: "closed" } })).toBe(false);
  });
});

describe("buildMinutes", () => {
  it("lists who came, the decisions and what changed in the file", () => {
    const m = buildMinutes({
      title: "مراجعة",
      openedAt: "2026-12-23T10:00:00Z",
      closedAt: "2026-12-23T10:24:30Z",
      members: [
        { id: CO, name: "نخلة تك", role: "member", last_seen_at: "2026-12-23T10:05:00Z" },
        { id: ACC, name: "سمير", role: "host", last_seen_at: "2026-12-23T10:20:00Z" },
        { id: INV, name: "ليلى", role: "member", last_seen_at: null },
      ],
      decisions: [{ body: "إيداع التصريح", assignee_id: ACC, due_date: "2027-01-20" }],
      events: [{ code: "invoice_added" }, { code: "g50_sent" }, { code: "invoice_added" }],
      file: {
        company: "نخلة تك",
        year: 2026,
        month: 12,
        openingTotal: 202100,
        closingTotal: 183100,
        status: "validated",
      },
    });
    expect(m.people.map((p) => p.name)).toEqual(["سمير", "نخلة تك"]);
    expect(m.minutes).toBe(24);
    expect(m.decisions).toEqual([
      { body: "إيداع التصريح", assignee: "سمير", due_date: "2027-01-20" },
    ]);
    expect(m.file).toMatchObject({ openingTotal: 202100, closingTotal: 183100, invoicesAdded: 2 });
  });
  it("works for a room without a file", () => {
    const m = buildMinutes({
      title: "x",
      openedAt: "2026-12-23T10:00:00Z",
      closedAt: "2026-12-23T10:00:20Z",
      members: [],
      decisions: [{ body: "بلا مسؤول", assignee_id: null, due_date: null }],
      events: [],
      file: null,
    });
    expect(m.file).toBeNull();
    expect(m.minutes).toBe(1);
    expect(m.decisions[0].assignee).toBeNull();
  });
});
