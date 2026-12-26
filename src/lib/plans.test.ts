import { describe, expect, it } from "vitest";
import {
  amountFor,
  DEFAULT_SETTINGS,
  entitlementOf,
  isPaid,
  periodEnd,
  planOf,
  PLANS,
  salesOpen,
  settingsSchema,
} from "@/lib/plans";
import { SUBTYPE_HINTS, SUBTYPES } from "@/lib/account-types";

const now = new Date("2027-03-15T12:00:00Z");
const on = { limitsFrom: "2027-02-01" };
const off = { limitsFrom: null };
const startup = { type: "enterprise", subtype: "Startup" };

describe("the plan of an account", () => {
  it("follows the kind of account", () => {
    expect(planOf("academic", "Student")).toBe("academic");
    expect(planOf("investor", "Investor")).toBe("investor");
    expect(planOf("professional", "Accountant")).toBe("office");
    expect(planOf("enterprise", "SME")).toBe("business");
    expect(planOf("enterprise", "Micro Enterprise")).toBe("project");
    expect(planOf("enterprise", null)).toBe("project");
  });
  it("every kind of account has a hint and a plan", () => {
    for (const [type, subtypes] of Object.entries(SUBTYPES)) {
      for (const s of subtypes) {
        expect(SUBTYPE_HINTS[s], s).toBeTruthy();
        expect(PLANS[planOf(type, s)]).toBeTruthy();
      }
    }
  });
});

describe("what an account may do today", () => {
  const trial = {
    status: "trialing",
    trial_ends_at: "2027-03-20T00:00:00Z",
    current_period_end: null,
  };
  it("studying and investing are always included", () => {
    const e = entitlementOf({ type: "academic", subtype: "Student" }, null, on, now);
    expect(e).toMatchObject({ plan: "academic", state: "included" });
  });
  it("nothing is limited before the admin decides the first day", () => {
    const over = { ...trial, trial_ends_at: "2026-01-01T00:00:00Z" };
    expect(entitlementOf(startup, over, off, now)).toMatchObject({
      plan: "project",
      state: "open",
    });
    expect(entitlementOf(startup, null, { limitsFrom: "2027-04-01" }, now).state).toBe("open");
  });
  it("trial, then the free plan", () => {
    expect(entitlementOf(startup, trial, on, now)).toMatchObject({
      plan: "project",
      state: "trial",
    });
    const over = { ...trial, trial_ends_at: "2027-03-14T00:00:00Z" };
    expect(entitlementOf(startup, over, on, now)).toMatchObject({ plan: "free", state: "free" });
    expect(entitlementOf(startup, null, on, now).plan).toBe("free");
  });
  it("a paid period counts until its end", () => {
    const paid = {
      status: "active",
      trial_ends_at: null,
      current_period_end: "2027-04-01T00:00:00Z",
    };
    expect(entitlementOf(startup, paid, on, now)).toMatchObject({
      plan: "project",
      state: "active",
    });
    const ended = { ...paid, current_period_end: "2027-03-01T00:00:00Z" };
    expect(entitlementOf(startup, ended, on, now).plan).toBe("free");
  });
  it("the limits start at midnight in Algeria", () => {
    const at = (iso: string) => entitlementOf(startup, null, on, new Date(iso)).state;
    expect(at("2027-01-31T22:59:00Z")).toBe("open");
    expect(at("2027-01-31T23:00:00Z")).toBe("free");
  });
});

describe("amounts and dates", () => {
  it("a year costs ten months", () => {
    expect(amountFor("project", 1, DEFAULT_SETTINGS)).toBe(1200);
    expect(amountFor("project", 6, DEFAULT_SETTINGS)).toBe(7200);
    expect(amountFor("office", 12, DEFAULT_SETTINGS)).toBe(49000);
  });
  it("adds to what is left, and stops at the end of a short month", () => {
    const day = (d: Date) => d.toISOString().slice(0, 10);
    expect(day(periodEnd(1, null, off, new Date("2027-01-31T10:00:00Z")))).toBe("2027-02-28");
    expect(day(periodEnd(3, "2027-04-01T00:00:00Z", on, now))).toBe("2027-07-01");
    expect(day(periodEnd(1, "2027-01-01T00:00:00Z", on, now))).toBe("2027-04-15");
    expect(day(periodEnd(12, null, on, now))).toBe("2028-03-15");
  });
  it("paying early does not use up the free days before the first day", () => {
    const later = { limitsFrom: "2027-06-10" };
    const end = periodEnd(3, null, later, now);
    expect(end.toISOString()).toBe("2027-09-09T23:00:00.000Z");
    expect(salesOpen(later)).toBe(true);
    expect(salesOpen(off)).toBe(false);
  });
  it("a paid plan never gives less than the free one", () => {
    const more = (a: number | null, b: number | null) => a === null || (b !== null && a >= b);
    for (const [id, p] of Object.entries(PLANS)) {
      expect(p.limits.assistant, id).toBeGreaterThanOrEqual(PLANS.free.limits.assistant);
      expect(more(p.limits.invoices, PLANS.free.limits.invoices), id).toBe(true);
      expect(more(p.limits.payslips, PLANS.free.limits.payslips), id).toBe(true);
    }
    expect(isPaid("free")).toBe(false);
  });
  it("the default settings are valid settings", () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });
});
