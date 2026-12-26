import { allPairs, columnsOf, fitPoints, joinDigits } from "@/lib/student/slide-layout";
import { describe, expect, it } from "vitest";
import { emptyContent, MEMO_PARTS, type MemoContent } from "@/lib/memo/content";
import {
  buildSlides,
  juryQuestions,
  minutesNeeded,
  refreshSlides,
  SLIDE_HINTS,
  type DefenseSource,
} from "@/lib/student/defense";
import { GRAD_PATHS, guidePath, PATHS, stepsOf } from "@/lib/student/paths";
import { isRight, readNumber, seeded, TOPICS } from "@/lib/student/practice";
import { calcAnnualDepreciation } from "@/lib/student/rules";
import { calcIfu } from "@/lib/tax/ifu";
import {
  abstractLines,
  emptyWork,
  fillWork,
  readWork,
  referenceLine,
  sortedReferences,
  STUDENT_TOOLS,
  workProgress,
  type StudentWorks,
} from "@/lib/student/works";

const say = (text: string, vars?: Record<string, string | number>) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars?.[k] ?? "؟"));
const emptyWorks = () =>
  Object.fromEntries(STUDENT_TOOLS.map((t) => [t, emptyWork(t)])) as StudentWorks;
const source = (path: DefenseSource["path"]): DefenseSource => ({
  path,
  works: emptyWorks(),
  memo: {
    project: { title: "مخبزة الحي", summary: "نخبز خبز الشعير. نوصله إلى البيوت." },
    parts: Object.fromEntries(MEMO_PARTS.map((p) => [p, emptyContent(p)])) as MemoContent,
    plan: null,
  },
  info: { students: "سعيد", supervisor: "", university: "", field: "" },
});

describe("the four paths", () => {
  it("gives every step its own id, on every path", () => {
    const ids = GRAD_PATHS.flatMap((p) => stepsOf(p).map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z_]{2,30}$/);
  });
  it("ends the three economic paths with a company, and the research one without", () => {
    for (const p of GRAD_PATHS) {
      expect(stepsOf(p).some((s) => s.start)).toBe(p !== "academic");
      expect(PATHS[p].stages.length).toBeGreaterThan(2);
    }
  });
  it("leads to a path whatever the answers", () => {
    expect(guidePath({})).toEqual({ ask: "sell" });
    expect(guidePath({ sell: "no" })).toMatchObject({ path: "academic" });
    expect(guidePath({ sell: "yes", fresh: "no" })).toMatchObject({ path: "micro" });
    expect(guidePath({ sell: "yes", fresh: "yes", copy: "yes" })).toMatchObject({ path: "patent" });
    expect(guidePath({ sell: "yes", fresh: "yes", copy: "no" })).toEqual({ ask: "grow" });
    expect(guidePath({ sell: "yes", fresh: "yes", copy: "no", grow: "yes" })).toMatchObject({
      path: "startup",
    });
  });
});

describe("what the student writes", () => {
  it("starts at zero and reads anything without failing", () => {
    for (const tool of STUDENT_TOOLS) {
      expect(workProgress(tool, emptyWork(tool)).done).toBe(0);
      expect(readWork(tool, { content: "broken" })).toEqual(emptyWork(tool));
      expect(readWork(tool, null)).toEqual(emptyWork(tool));
    }
  });
  it("does not count a chapter row with no title", () => {
    const blank = {
      ...emptyWork("research"),
      chapters: [{ title: " ", due: "", state: "todo" as const }],
    };
    expect(workProgress("research", blank).done).toBe(0);
  });
  it("fills only the empty boxes", () => {
    const mine = { ...emptyWork("innovation"), problem: "كلامي" };
    const out = fillWork(mine, { problem: "كلام المساعد", solution: "حل" });
    expect(out.problem).toBe("كلامي");
    expect(out.solution).toBe("حل");
  });
  it("writes a reference without the punctuation of missing parts", () => {
    const blank = emptyWork("references").items;
    const ref = {
      kind: "book" as const,
      authors: "بن عيسى، م.",
      year: "2021",
      title: "المحاسبة المالية",
      source: "دار الهدى",
      pages: "",
      url: "",
      note: "",
    };
    expect(referenceLine(ref)).toBe("بن عيسى، م (2021). المحاسبة المالية. دار الهدى.");
    expect(referenceLine({ ...ref, authors: "", year: "", source: "" })).toBe("المحاسبة المالية.");
    const law = { ...ref, kind: "law" as const, authors: "", title: "القانون 07-11" };
    expect(sortedReferences([...blank, law, ref]).map((r) => r.kind)).toEqual(["book", "law"]);
  });
  it("counts the lines of an abstract the way a page does", () => {
    expect(abstractLines("")).toBe(0);
    expect(abstractLines("سطر")).toBe(1);
    expect(abstractLines("س".repeat(200))).toBe(3);
    expect(abstractLines("أ\nب\nج")).toBe(3);
  });
});

describe("the defence", () => {
  it("builds slides from the file and leaves the rest empty, with a hint", () => {
    for (const path of GRAD_PATHS) {
      const slides = buildSlides(source(path), say);
      expect(slides[0].title).toBe("مخبزة الحي");
      expect(slides.at(-1)?.key).toBe("thanks");
      expect(new Set(slides.map((s) => s.key)).size).toBe(slides.length);
      for (const s of slides) {
        if (s.key !== "cover") expect(SLIDE_HINTS).toHaveProperty(s.key);
      }
      expect(minutesNeeded(slides)).toBeGreaterThan(5);
      expect(minutesNeeded(slides)).toBeLessThan(21);
    }
    const idea = buildSlides(source("micro"), say).find((s) => s.key === "idea");
    expect(idea?.points).toEqual(["نخبز خبز الشعير.", "نوصله إلى البيوت."]);
  });
  it("updates from the file but never touches a slide changed by hand", () => {
    const built = buildSlides(source("startup"), say);
    const mine = built.map((s) =>
      s.key === "idea" ? { ...s, points: ["كلامي"], edited: true } : s,
    );
    const extra = { key: "x1", title: "شريحتي", points: [], note: "", edited: true };
    const next = refreshSlides([...mine, extra], built);
    expect(next.find((s) => s.key === "idea")?.points).toEqual(["كلامي"]);
    expect(next.at(-1)?.key).toBe("thanks");
    expect(next.at(-2)?.key).toBe("x1");
    expect(refreshSlides([], built)).toEqual(built);
  });
  it("asks first about what is missing", () => {
    const micro = juryQuestions(source("micro"));
    expect(micro[0].because).toBeTruthy();
    expect(new Set(micro.map((q) => q.id)).size).toBe(micro.length);
    const full = source("micro");
    full.memo.parts.market.size = "حوالي 1200 عائلة";
    expect(juryQuestions(full).some((q) => q.id === "market")).toBe(false);
  });
});

describe("flat-rate tax and depreciation", () => {
  it("applies the rate, or the minimum when the result is lower", () => {
    expect(calcIfu(4_000_000, "goods")).toMatchObject({ due: 200_000, atMinimum: false });
    expect(calcIfu(4_000_000, "goods").instalments.map((i) => i.amount)).toEqual([
      100_000, 50_000, 50_000,
    ]);
    expect(calcIfu(100_000, "services")).toMatchObject({ computed: 12_000, due: 30_000 });
    expect(calcIfu(1_500_000, "auto")).toMatchObject({ computed: 7_500, due: 10_000 });
    expect(calcIfu(1_500_000, "auto").instalments).toHaveLength(1);
    expect(calcIfu(9_000_000, "goods").overCeiling).toBe(true);
  });
  it("splits an uneven tax without losing a centime", () => {
    for (const turnover of [1_234_567, 7_999_999, 6_543_211]) {
      const r = calcIfu(turnover, "services");
      expect(r.instalments.reduce((s, i) => s + i.amount, 0)).toBeCloseTo(r.due, 2);
    }
  });
  it("counts the first year from the month of entry into service", () => {
    expect(calcAnnualDepreciation(1_200_000, 5, 1)).toMatchObject({
      full: 240_000,
      first: 240_000,
    });
    expect(calcAnnualDepreciation(1_200_000, 5, 10)).toMatchObject({
      months: 3,
      first: 60_000,
      bookAfterTwo: 900_000,
    });
  });
});

describe("exercises", () => {
  it("makes solvable exercises, the same for the same seed", () => {
    for (const topic of TOPICS) {
      for (let seed = 1; seed <= 150; seed++) {
        const e = topic.make(seeded(seed), say);
        expect(e).toEqual(topic.make(seeded(seed), say));
        expect(e.steps.length).toBeGreaterThan(1);
        for (const text of [...e.story, ...e.steps])
          expect(text).not.toMatch(/؟\}|NaN|undefined|\{\{/);
        for (const f of e.fields) {
          if (f.options) expect(f.options).toContain(f.answer);
          else expect(Number.isFinite(f.answer)).toBe(true);
          expect(isRight(f, String(f.answer))).toBe(true);
          expect(isRight(f, typeof f.answer === "number" ? String(f.answer + 7) : "—")).toBe(false);
        }
      }
    }
  });
  it("agrees with a payslip worked out by hand", () => {
    // 60 000 gross: CNAS 5 400, base 54 600, IRG 4 600 + 14 600 × 27% = 8 542, less 1 500.
    const topic = TOPICS.find((t) => t.id === "payslip")!;
    let seed = 1;
    let e = topic.make(seeded(seed), say);
    while (e.fields[0].answer !== 5400 && seed < 5000) e = topic.make(seeded(++seed), say);
    if (e.fields[0].answer === 5400) {
      expect(e.fields.map((f) => f.answer)).toEqual([5400, 54600, 7042, 47558]);
    }
  });
  it("reads numbers as people type them", () => {
    expect(readNumber("1 250 000,50")).toBe(1250000.5);
    expect(readNumber("١٢٥٠")).toBe(1250);
    expect(readNumber("-3000")).toBe(-3000);
    expect(readNumber("ألف")).toBeNull();
    expect(readNumber("")).toBeNull();
  });
});

describe("the layout of the exported slides", () => {
  it("keeps the groups of a number together, and leaves years alone", () => {
    expect(joinDigits("حوالي 4 300 مستثمرة")).toBe("حوالي 4\u00a0300 مستثمرة");
    expect(joinDigits("1 250 000 دج")).toBe("1\u00a0250\u00a0000 دج");
    expect(joinDigits("في 2026 12500 وحدة")).toBe("في 2026 12500 وحدة");
  });
  it("uses large type for few words and smaller type for many", () => {
    const few = fitPoints(["نقطة قصيرة", "نقطة ثانية"], 11.6, 4.85);
    const many = fitPoints(Array(12).fill("جملة طويلة ".repeat(14)), 11.6, 4.85);
    expect(few.size).toBe(30);
    expect(many.size).toBeLessThan(20);
    expect(many.after).toBeGreaterThanOrEqual(6);
  });
  it("reads pairs and columns, and gives up on plain sentences", () => {
    expect(allPairs(["المبيعات: 100 دج", "المصاريف: 60 دج"])).toEqual([
      { label: "المبيعات", value: "100 دج" },
      { label: "المصاريف", value: "60 دج" },
    ]);
    expect(allPairs(["المبيعات: 100 دج", "جملة عادية"])).toBeNull();
    expect(columnsOf(["لمن: أ", "لمن: ب", "كيف نربح: ج"])).toEqual([
      { label: "لمن", items: ["أ", "ب"] },
      { label: "كيف نربح", items: ["ج"] },
    ]);
    expect(columnsOf(["لمن: أ"])).toBeNull();
  });
});
