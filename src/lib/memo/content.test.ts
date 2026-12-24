import { describe, expect, it } from "vitest";
import {
  costTotals,
  emptyContent,
  fillEmpty,
  MEMO_PARTS,
  memoSchemas,
  progressOf,
  readContent,
  splitIdeas,
} from "./content";

describe("reading saved parts", () => {
  it("returns what was saved in the new form", () => {
    const content = { ...emptyContent("swot"), strengths: ["فريق"] };
    expect(readContent("swot", { v: 2, content })).toEqual(content);
  });
  it("splits an old canvas into ideas, without its bullets", () => {
    const blocks = {
      customerSegments: "- أصحاب المطاعم\n2. الفنادق\n\n• **المقاهي**",
      channels: "المعارض",
    };
    const read = readContent("bmc", { blocks });
    expect(read.customerSegments).toEqual(["أصحاب المطاعم", "الفنادق", "المقاهي"]);
    expect(read.channels).toEqual(["المعارض"]);
    expect(read.keyPartners).toEqual([]);
  });
  it("keeps every paragraph of an old draft", () => {
    const read = readContent("market", {
      sections: [
        { title: "حجم السوق", content: "سوق نامية" },
        { title: "المنافسون", content: "ثلاثة" },
      ],
      checklist: ["استبيان"],
    });
    expect(read.extra.map((e) => e.text)).toEqual(["سوق نامية", "ثلاثة", "- استبيان"]);
  });
  it("drops the copy of the form that an old failed draft saved", () => {
    const read = readContent(
      "swot",
      {
        sections: [
          { title: "مقدمة", content: "وصف مشروعي" },
          { title: "ملاحظات", content: "—" },
        ],
      },
      ["وصف مشروعي"],
    );
    expect(read.extra).toEqual([]);
  });
  it("never throws on something unreadable", () => {
    for (const part of MEMO_PARTS) {
      for (const bad of [
        null,
        "x",
        [],
        { v: 2, content: 5 },
        { sections: "x" },
        { blocks: { channels: 4 } },
      ]) {
        expect(memoSchemas[part].safeParse(readContent(part, bad)).success).toBe(true);
      }
    }
  });
  it("cuts very long old text to what can be saved again", () => {
    const read = readContent("bmc", { blocks: { channels: "x".repeat(5000) } });
    expect(memoSchemas.bmc.safeParse(read).success).toBe(true);
    expect(splitIdeas("a\n".repeat(60))).toHaveLength(30);
  });
});

describe("progress and suggestions", () => {
  it("does not count blank rows", () => {
    const c = { ...emptyContent("technical"), people: [{ role: "", count: 0 }], location: "بسكرة" };
    expect(progressOf("technical", c)).toEqual({ done: 1, total: 5 });
  });
  it("fills empty boxes only", () => {
    const mine = { ...emptyContent("swot"), strengths: ["خبرتي"] };
    const merged = fillEmpty("swot", mine, {
      ...emptyContent("swot"),
      strengths: ["من المساعد"],
      threats: ["منافسة"],
    });
    expect(merged.strengths).toEqual(["خبرتي"]);
    expect(merged.threats).toEqual(["منافسة"]);
  });
});

describe("costTotals", () => {
  const base = emptyContent("costs");
  it("adds up and tells when the investment comes back", () => {
    const t = costTotals({
      ...base,
      investments: [{ label: "فرن", amount: 900_000 }],
      monthly: [{ label: "كراء", amount: 60_000 }],
      revenue: [{ label: "خبز", qty: 1000, price: 160 }],
    });
    expect(t).toEqual({
      investment: 900_000,
      costs: 60_000,
      revenue: 160_000,
      result: 100_000,
      payback: 9,
    });
  });
  it("gives no payback to a project that loses money", () => {
    const t = costTotals({
      ...base,
      investments: [{ label: "x", amount: 5 }],
      monthly: [{ label: "y", amount: 9 }],
    });
    expect(t.payback).toBeNull();
  });
});
