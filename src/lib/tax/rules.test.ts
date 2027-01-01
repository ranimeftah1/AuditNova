import { describe, expect, it } from "vitest";
import {
  ADVANCE_RATE,
  CASH_LIMIT,
  NEW_COMPANY_BASE,
  STAMP_MAX,
  stampDuty,
} from "@/lib/tax/calculations";
import { CNAS_EMPLOYEE_RATE, CNAS_EMPLOYER_RATE, IBS_RATES, TVA_RATES } from "@/lib/tax/constants";
import { IFU_RULES } from "@/lib/tax/ifu";
import { RULES, searchRules } from "@/lib/tax/rules";

const text = (id: string) => RULES.find((r) => r.id === id)!.text;
const has = (id: string, ...parts: string[]) => {
  for (const p of parts) expect(text(id), `${id}: ${p}`).toContain(p);
};
const pc = (n: number) => `${String(Math.round(n * 1000) / 10).replace(".", ",")}%`;
const da = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, " ");

describe("the written rules say what the tools compute", () => {
  it("rates", () => {
    has("tva", pc(TVA_RATES.standard), pc(TVA_RATES.reduced));
    has("ibs", pc(IBS_RATES.production), pc(IBS_RATES.construction), pc(IBS_RATES.standard));
    has("advances", pc(ADVANCE_RATE), pc(NEW_COMPANY_BASE));
    has("cnas", pc(CNAS_EMPLOYER_RATE), pc(CNAS_EMPLOYEE_RATE));
    has("ifu", pc(IFU_RULES.goods.rate), pc(IFU_RULES.services.rate));
    has("auto", pc(IFU_RULES.auto.rate));
  });
  it("ceilings and minimums", () => {
    has("ifu", da(IFU_RULES.goods.ceiling), da(IFU_RULES.goods.minimum));
    has("auto", da(IFU_RULES.auto.ceiling), da(IFU_RULES.auto.minimum));
  });
  it("the stamp duty brackets", () => {
    expect([stampDuty(300), stampDuty(301), stampDuty(30_000), stampDuty(100_000)]).toEqual([
      0, 5, 300, 1500,
    ]);
    expect(stampDuty(100_001)).toBe(2002);
    has("stamp", da(STAMP_MAX.amount));
    has("tva-right", da(CASH_LIMIT));
  });
  it("every rule has a reference and its own id", () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
    for (const r of RULES) expect(r.ref.length, r.id).toBeGreaterThan(3);
  });
  it("finds a rule in Arabic or French, with or without accents", () => {
    const ids = (q: string) => searchRules(q, (r) => r.title).map((r) => r.id);
    expect(ids("sécurité sociale")).toEqual(["cnas"]);
    expect(ids("securite")).toEqual(["cnas"]);
    expect(ids("المقاول الذاتي")).toEqual(["auto"]);
    expect(ids("acomptes")).toEqual(["advances"]);
    expect(ids("xyz")).toEqual([]);
  });
});
