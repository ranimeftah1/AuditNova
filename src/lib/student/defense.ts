import type { Memo } from "@/lib/cde.functions";
import { computeFinancialPlan, formatDzd } from "@/lib/financial-plan";
import { costTotals, planProgress } from "@/lib/memo/content";
import { chaptersOf, type GradPath } from "@/lib/student/paths";
import { sortedReferences, type StudentWorks } from "@/lib/student/works";

/**
 * The defence, built from what the student has already written: the slides, and
 * the questions a jury is likely to ask. Nothing is invented: a slide with no
 * material says what is missing.
 */

export type DefenseSource = {
  path: GradPath;
  works: StudentWorks;
  memo: Memo;
  info: { students: string; supervisor: string; university: string; field: string };
};
export type Slide = StudentWorks["defense"]["slides"][number];
/** A text of the interface: Arabic key, and the values that go in its places. */
export type Say = (text: string, vars?: Record<string, string | number>) => string;

const MAX_POINTS = 6;

/** Short points for a slide: the sentences of a paragraph, one by one. */
export function sentences(value: string, max = 3): string[] {
  return value
    .split(/(?<=[.!?؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);
}

const some = (items: string[], max = MAX_POINTS) =>
  items
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);

/** What each empty slide asks for. */
export const SLIDE_HINTS: Record<string, string> = {
  idea: "اكتب فكرة المشروع في بطاقة المشروع.",
  problem: "اكتب المشكلة والحل في «الجوانب الابتكارية».",
  innovation: "اكتب ما الجديد في «الجوانب الابتكارية».",
  market: "املأ «دراسة السوق».",
  rivals: "أضف المنافسين في «دراسة السوق».",
  model: "املأ «نموذج العمل BMC».",
  work: "املأ «الدراسة التقنية».",
  prototype: "املأ «النموذج الأولي».",
  money: "املأ «التكاليف والإيرادات».",
  years: "املأ «الخطة المالية».",
  risks: "املأ نقاط الضعف والتهديدات في «تحليل SWOT».",
  next: "أضف رزنامة الانطلاق في «الدراسة التقنية».",
  question: "اكتب الإشكالية في «خطة البحث».",
  hypotheses: "اكتب الأسئلة والفرضيات في «خطة البحث».",
  method: "اكتب المنهج وميدان الدراسة في «خطة البحث».",
  plan: "أضف الفصول في «خطة البحث».",
  results: "اكتب هنا أهم ثلاث نتائج وصلت إليها.",
  advice: "اكتب هنا ما تقترحه بناءً على النتائج.",
  limits: "اكتب هنا ما لم تستطع دراسته، ولماذا.",
  references: "أضف المراجع في «المراجع».",
  prior: "سجّل بحثك عن الأسبقية في «ملف البراءة».",
  claims: "اكتب المطالب في «ملف البراءة».",
  filing: "اكتب هنا تاريخ الإيداع لدى INAPI ورقمه.",
  thanks: "",
};

export function buildSlides(src: DefenseSource, say: Say): Slide[] {
  const { path, works, memo, info } = src;
  const { parts, project, plan } = memo;
  const slide = (key: string, title: string, points: string[]): Slide => ({
    key,
    title: say(title),
    points,
    note: "",
    edited: false,
  });
  const cover: Slide = {
    key: "cover",
    title: project.title || works.patent.title || say("عنوان المذكرة"),
    points: some([
      info.students && say("من إعداد: {{v0}}", { v0: info.students }),
      info.supervisor && say("تحت إشراف: {{v0}}", { v0: info.supervisor }),
      [info.university, info.field].filter(Boolean).join(" — "),
    ]),
    note: "",
    edited: false,
  };
  const thanks = slide("thanks", "شكراً على إصغائكم", []);

  if (path === "academic") {
    const r = works.research;
    return [
      cover,
      slide("question", "الإشكالية", sentences(r.question)),
      slide("hypotheses", "الأسئلة والفرضيات", some([...r.subQuestions, ...r.hypotheses])),
      slide("method", "المنهج وميدان الدراسة", [
        ...sentences(r.method, 3),
        ...sentences(r.field, 2),
      ]),
      slide(
        "plan",
        "خطة المذكرة",
        some(
          r.chapters.map((c) => c.title),
          8,
        ),
      ),
      slide("results", "أهم النتائج", []),
      slide("advice", "التوصيات", []),
      slide("limits", "حدود الدراسة", []),
      slide(
        "references",
        "أهم المراجع",
        sortedReferences(works.references.items)
          .slice(0, 5)
          .map((x) => [x.authors.trim(), x.title.trim()].filter(Boolean).join(": ")),
      ),
      thanks,
    ];
  }

  const { innovation, prototype, patent } = works;
  const totals = costTotals(parts.costs);
  const money = formatDzd;
  const rivals = parts.market.competitors.filter((c) => c.name.trim());
  const modelSlide = slide(
    "model",
    "نموذج العمل",
    some([
      ...parts.bmc.customerSegments.slice(0, 2).map((v) => say("لمن: {{v0}}", { v0: v })),
      ...parts.bmc.valuePropositions.slice(0, 2).map((v) => say("ماذا نقدم: {{v0}}", { v0: v })),
      ...parts.bmc.revenueStreams.slice(0, 2).map((v) => say("كيف نربح: {{v0}}", { v0: v })),
    ]),
  );
  const prototypeSlide = slide("prototype", "النموذج الأولي", [
    ...sentences(prototype.description, 3),
    ...prototype.tests
      .filter((t) => t.result.trim())
      .slice(0, 3)
      .map((t) => [t.what.trim(), t.result.trim()].filter(Boolean).join(": ")),
  ]);

  if (path === "patent") {
    return [
      cover,
      slide("idea", "الفكرة", sentences(project.summary)),
      slide(
        "prior",
        "ما الموجود اليوم",
        some([
          ...sentences(patent.prior, 2),
          ...patent.searches
            .filter((s) => s.found.trim())
            .slice(0, 4)
            .map((s) => [s.found.trim(), s.difference.trim()].filter(Boolean).join(" — ")),
        ]),
      ),
      slide("problem", "الحل", sentences(patent.solution, 4)),
      slide("claims", "ما نطلب حمايته", some(patent.claims, 5)),
      prototypeSlide,
      modelSlide,
      slide("filing", "وضع الإيداع", []),
      thanks,
    ];
  }

  const years = plan && planProgress(plan).done > 0 ? computeFinancialPlan(plan) : null;
  const list: Slide[] = [cover, slide("idea", "الفكرة", sentences(project.summary))];
  if (path === "startup") {
    list.push(
      slide("problem", "المشكلة والحل", [
        ...sentences(innovation.problem, 2),
        ...sentences(innovation.solution, 3),
      ]),
      slide("innovation", "ما الجديد؟", [
        ...sentences(innovation.difference, 3),
        ...some(innovation.values, 3),
      ]),
    );
  }
  list.push(
    slide("market", "السوق", [
      ...sentences(parts.market.size, 2),
      ...sentences(parts.market.target, 2),
    ]),
    slide(
      "rivals",
      "المنافسون ومكاننا بينهم",
      rivals
        .slice(0, 4)
        .map((c) =>
          c.weaknesses.trim()
            ? say("{{v0}}: ينقصه {{v1}}", { v0: c.name.trim(), v1: c.weaknesses.trim() })
            : c.name.trim(),
        ),
    ),
    modelSlide,
    slide("work", "كيف نعمل", some(parts.technical.process, 5)),
  );
  if (path === "startup") list.push(prototypeSlide);
  list.push(
    slide(
      "money",
      "الأرقام كل شهر",
      totals.investment || totals.revenue || totals.costs
        ? some([
            totals.investment > 0
              ? say("الاستثمار للانطلاق: {{v0}}", { v0: money(totals.investment) })
              : "",
            totals.revenue > 0 ? say("المبيعات: {{v0}}", { v0: money(totals.revenue) }) : "",
            totals.costs > 0 ? say("المصاريف: {{v0}}", { v0: money(totals.costs) }) : "",
            totals.revenue > 0 ? say("ما يبقى: {{v0}}", { v0: money(totals.result) }) : "",
            totals.payback
              ? say("نسترجع الاستثمار في حوالي {{v0}} شهراً", { v0: totals.payback })
              : "",
          ])
        : [],
    ),
    slide(
      "years",
      "خمس سنوات",
      years
        ? years.years.map((y, i) =>
            say("السنة {{v0}}: مبيعات {{v1}}، نتيجة {{v2}}", {
              v0: i + 1,
              v1: money(y.revenue),
              v2: money(y.netResult),
            }),
          )
        : [],
    ),
  );
  if (path === "micro") {
    list.push(
      slide(
        "risks",
        "المخاطر وكيف نواجهها",
        some([...parts.swot.weaknesses, ...parts.swot.threats], 5),
      ),
    );
  }
  list.push(
    slide(
      "next",
      "الأشهر القادمة",
      parts.technical.schedule
        .filter((t) => t.task.trim())
        .slice(0, 5)
        .map((t) => say("الشهر {{v0}}: {{v1}}", { v0: t.start, v1: t.task.trim() })),
    ),
    thanks,
  );
  return list;
}

/** New slides from the file; the ones changed by hand stay as they are, in their place. */
export function refreshSlides(current: Slide[], built: Slide[]): Slide[] {
  if (!current.length) return built;
  const kept = new Map(current.map((s) => [s.key, s]));
  const fromFile = built.map((s) => {
    const mine = kept.get(s.key);
    kept.delete(s.key);
    return mine ? (mine.edited ? mine : { ...s, note: mine.note }) : s;
  });
  // Slides the student added stay just before the last one.
  const added = [...kept.values()].filter((s) => s.edited);
  return added.length ? [...fromFile.slice(0, -1), ...added, ...fromFile.slice(-1)] : fromFile;
}

/** About a minute and a half for a slide with material, half a minute for the first and the last. */
export function minutesNeeded(slides: Slide[]): number {
  const full = slides.filter((s) => s.key !== "cover" && s.key !== "thanks").length;
  return Math.round(full * 1.5 + 1);
}

export type JuryQuestion = {
  id: string;
  question: string;
  /** Set when the file itself invites the question: a figure or a part is missing. */
  because?: string;
};

const digits = /[0-9٠-٩]/;

/** The questions to prepare: first those the file itself invites, then the usual ones. */
export function juryQuestions(src: DefenseSource): JuryQuestion[] {
  const { path, works, memo } = src;
  const { parts, plan } = memo;
  const out: JuryQuestion[] = [];
  const ask = (id: string, question: string, because?: string) =>
    out.push({ id, question, because });

  if (path === "academic") {
    const r = works.research;
    if (!r.hypotheses.some((h) => h.trim())) {
      ask("hypothesis", "ما فرضيتك؟ وهل أثبتتها النتائج أم نفتها؟", "لا توجد فرضيات في خطة البحث.");
    }
    if (!r.field.trim()) {
      ask("sample", "كيف اخترت العينة أو المؤسسة، ولماذا؟", "ميدان الدراسة غير مكتوب.");
    }
    if (sortedReferences(works.references.items).length < 10) {
      ask("sources", "ما أحدث مرجع اعتمدت عليه؟", "أقل من عشرة مراجع مسجلة.");
    }
    ask("why", "لماذا اخترت هذا الموضوع الآن؟");
    ask("new", "ما الذي تضيفه دراستك إلى ما سبقها؟");
    ask("method", "لماذا هذا المنهج وليس غيره؟");
    ask("limits", "ما حدود دراستك؟ وما الذي كنت ستفعله لو كان لك وقت أكثر؟");
    ask("use", "من يستفيد من نتائجك، وكيف يطبقها؟");
    return out;
  }

  const chapters = new Set(chaptersOf(path));
  if (chapters.has("market")) {
    if (!digits.test(parts.market.size)) {
      ask("market", "كم زبوناً محتملاً عندك، ومن أين جاء الرقم؟", "لا يوجد رقم في حجم السوق.");
    }
    if (!parts.market.competitors.some((c) => c.name.trim())) {
      ask("rivals", "من يبيع هذا اليوم لزبونك؟", "لا يوجد منافس مسجل.");
    }
  }
  if (chapters.has("costs")) {
    const t = costTotals(parts.costs);
    if (t.revenue > 0 && t.result <= 0) {
      ask("loss", "متى يتوقف المشروع عن الخسارة؟", "المصاريف الشهرية أكبر من المبيعات.");
    }
    if (t.payback && t.payback > 60) {
      ask(
        "payback",
        "كيف تقنع البنك بمدة استرجاع طويلة؟",
        "استرجاع الاستثمار يأخذ أكثر من خمس سنوات.",
      );
    }
    if (!t.costs) ask("costs", "ما مصاريفك الثابتة كل شهر؟", "المصاريف الشهرية فارغة.");
  }
  if (chapters.has("financial") && planProgress(plan).done === 0) {
    ask("breakeven", "كم وحدة تبيع لتغطي مصاريفك؟", "الخطة المالية فارغة.");
  }
  if (path === "startup" || path === "patent") {
    if (!works.prototype.tests.some((t) => t.result.trim())) {
      ask("tests", "من جرّب النموذج الأولي، وماذا قال؟", "لا توجد نتيجة تجربة مسجلة.");
    }
  }
  if (path === "startup") {
    if (!works.innovation.difference.trim()) {
      ask("different", "ما الجديد مقارنة بالحلول الموجودة؟", "خانة «ما الجديد» فارغة.");
    }
    ask("copy", "ماذا تفعل إذا قلّدك منافس أكبر منك؟");
    ask("grow", "كيف تصل إلى عشرة أضعاف الزبائن دون عشرة أضعاف المصاريف؟");
    ask("team", "من في الفريق يستطيع بناء المنتج، ومن يستطيع بيعه؟");
  }
  if (path === "patent") {
    if (works.patent.searches.filter((s) => s.found.trim()).length < 3) {
      ask(
        "prior",
        "ما أقرب براءة إلى اختراعك، وما الفرق؟",
        "أقل من ثلاث نتائج في البحث عن الأسبقية.",
      );
    }
    if (works.patent.claims.filter((c) => c.trim()).length < 2) {
      ask("claims", "ما الذي تحميه بالضبط؟", "المطالب قليلة أو فارغة.");
    }
    ask("filed", "هل أودعت الطلب لدى INAPI؟ وما رقمه؟");
    ask("use", "من سيستعمل الاختراع أو يشتري رخصته؟");
  }
  if (path === "micro") {
    ask("start", "ماذا تفعل في أول ثلاثة أشهر؟");
    ask("permit", "ما الرخص أو الاعتمادات التي يحتاجها النشاط؟");
    ask("bad", "ماذا لو كانت مبيعاتك نصف ما توقعت؟");
  }
  ask("money", "كيف تموّل المشروع، وكم تضع من مالك؟");
  ask("first", "من هو أول زبون سيدفع لك؟");
  return out;
}
