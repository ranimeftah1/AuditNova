import { calcAnnualDepreciation, calcIfu, type IfuActivity } from "@/lib/student/rules";
import {
  calcG50,
  calcInvoiceTotals,
  calcIrgFromTaxable,
  calcPayrollLine,
  irgFromBareme,
  roundDzd,
} from "@/lib/tax/calculations";
import { IBS_RATES, INVOICE_ACCOUNTS, type IbsRegime } from "@/lib/tax/constants";
import type { Say } from "@/lib/student/defense";

/**
 * Exercises with new figures each time, corrected on the spot. The answers come
 * from the same calculators as the rest of the platform, never from a list.
 */

export type Field = {
  id: string;
  label: string;
  answer: number | string;
  /** Codes to choose from; without them the answer is a number. */
  options?: string[];
  /** Money is accepted within one dinar; a count must be exact. */
  exact?: boolean;
};
export type Exercise = { story: string[]; fields: Field[]; steps: string[] };
export type Topic = {
  id: string;
  title: string;
  about: string;
  level: 1 | 2 | 3;
  make: (rand: () => number, say: Say) => Exercise;
};

/** A small repeatable generator: the same seed gives the same exercise. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(rand: () => number, items: readonly T[]): T =>
  items[Math.min(items.length - 1, Math.floor(rand() * items.length))];
const between = (rand: () => number, min: number, max: number, step: number) =>
  min + Math.floor(rand() * (Math.floor((max - min) / step) + 1)) * step;

/** Money as it is written in the texts: grouped, and kept left to right inside Arabic. */
export const dz = (n: number) =>
  `\u2066${n.toLocaleString("fr-DZ", { maximumFractionDigits: 2 })}\u2069`;
const percent = (rate: number) => `\u2066${roundDzd(rate * 100)}%\u2069`;

export const TOPICS: Topic[] = [
  {
    id: "invoice",
    title: "فاتورة وTVA",
    about: "من المبلغ خارج الرسم إلى المبلغ الإجمالي.",
    level: 1,
    make: (rand, say) => {
      const quantity = between(rand, 5, 60, 1);
      const unitPrice = between(rand, 800, 15000, 50);
      const reduced = rand() < 0.35;
      const t = calcInvoiceTotals([
        { description: "", quantity, unitPrice, tvaRateKey: reduced ? "reduced" : "standard" },
      ]);
      const rate = t.lines[0].rate;
      return {
        story: [
          say("مؤسسة تبيع {{v0}} وحدة بسعر {{v1}} دج للوحدة خارج الرسم.", {
            v0: quantity,
            v1: dz(unitPrice),
          }),
          say("المنتوج خاضع لـ TVA بمعدل {{v0}}.", { v0: percent(rate) }),
        ],
        fields: [
          { id: "ht", label: "المبلغ خارج الرسم (HT)", answer: t.totalHt },
          { id: "tva", label: "TVA", answer: t.totalTva },
          { id: "ttc", label: "المبلغ الإجمالي (TTC)", answer: t.totalTtc },
        ],
        steps: [
          say("HT = {{v0}} × {{v1}} = {{v2}} دج", {
            v0: quantity,
            v1: dz(unitPrice),
            v2: dz(t.totalHt),
          }),
          say("TVA = {{v0}} × {{v1}} = {{v2}} دج", {
            v0: dz(t.totalHt),
            v1: percent(rate),
            v2: dz(t.totalTva),
          }),
          say("TTC = HT + TVA = {{v0}} دج", { v0: dz(t.totalTtc) }),
        ],
      };
    },
  },
  {
    id: "journal",
    title: "القيد المحاسبي للفاتورة",
    about: "اختر حسابات SCF الصحيحة.",
    level: 1,
    make: (rand, say) => {
      const sale = rand() < 0.5;
      const nature = pick(rand, ["goods", "products", "services"] as const);
      const ht = between(rand, 20000, 900000, 1000);
      const t = calcInvoiceTotals([
        { description: "", quantity: 1, unitPrice: ht, tvaRateKey: "standard" },
      ]);
      const account = INVOICE_ACCOUNTS[sale ? "sale" : "purchase"][nature];
      const what = {
        sale: { goods: "بضاعة", products: "منتجات من صنعها", services: "خدمة" },
        purchase: { goods: "بضاعة", products: "مواد أولية", services: "خدمة" },
      }[sale ? "sale" : "purchase"][nature];
      const codes = ["380", "381", "401", "411", "4456", "4457", "512", "604", "700", "701", "706"];
      const fields: Field[] = sale
        ? [
            { id: "debit", label: "الحساب المدين بالمبلغ TTC", answer: "411", options: codes },
            { id: "main", label: "الحساب الدائن بالمبلغ HT", answer: account, options: codes },
            { id: "tva", label: "الحساب الدائن بمبلغ TVA", answer: "4457", options: codes },
          ]
        : [
            { id: "main", label: "الحساب المدين بالمبلغ HT", answer: account, options: codes },
            { id: "tva", label: "الحساب المدين بمبلغ TVA", answer: "4456", options: codes },
            { id: "credit", label: "الحساب الدائن بالمبلغ TTC", answer: "401", options: codes },
          ];
      return {
        story: [
          sale
            ? say("مؤسسة باعت على الحساب {{v0}} بمبلغ {{v1}} دج خارج الرسم، TVA 19%.", {
                v0: say(what),
                v1: dz(ht),
              })
            : say("مؤسسة اشترت على الحساب {{v0}} بمبلغ {{v1}} دج خارج الرسم، TVA 19%.", {
                v0: say(what),
                v1: dz(ht),
              }),
          say("ما حسابات القيد؟"),
        ],
        fields,
        steps: sale
          ? [
              say("الزبون مدين بكل المبلغ: ح/411 = {{v0}} دج", { v0: dz(t.totalTtc) }),
              say("الإيراد خارج الرسم: ح/{{v0}} = {{v1}} دج", { v0: account, v1: dz(t.totalHt) }),
              say("TVA المحصّلة دين للدولة: ح/4457 = {{v0}} دج", { v0: dz(t.totalTva) }),
            ]
          : [
              say("المشتريات خارج الرسم: ح/{{v0}} = {{v1}} دج", { v0: account, v1: dz(t.totalHt) }),
              say("TVA القابلة للاسترجاع: ح/4456 = {{v0}} دج", { v0: dz(t.totalTva) }),
              say("المورد دائن بكل المبلغ: ح/401 = {{v0}} دج", { v0: dz(t.totalTtc) }),
            ],
      };
    },
  },
  {
    id: "breakeven",
    title: "نقطة التعادل",
    about: "كم وحدة تبيع لتغطي مصاريفك.",
    level: 1,
    make: (rand, say) => {
      const variable = between(rand, 200, 3000, 50);
      const margin = between(rand, 100, 2000, 50);
      const price = variable + margin;
      const fixed = between(rand, 60000, 900000, 5000);
      const units = Math.ceil(fixed / margin);
      return {
        story: [
          say("المصاريف الثابتة في الشهر: {{v0}} دج.", { v0: dz(fixed) }),
          say("تكلفة الوحدة المتغيرة {{v0}} دج، وسعر بيعها {{v1}} دج.", {
            v0: dz(variable),
            v1: dz(price),
          }),
        ],
        fields: [
          { id: "margin", label: "الهامش على الوحدة", answer: margin },
          { id: "units", label: "عدد الوحدات عند التعادل", answer: units, exact: true },
          { id: "sales", label: "رقم الأعمال عند هذا العدد", answer: units * price },
        ],
        steps: [
          say("الهامش = {{v0}} − {{v1}} = {{v2}} دج", {
            v0: dz(price),
            v1: dz(variable),
            v2: dz(margin),
          }),
          say("العدد = {{v0}} ÷ {{v1}}، ويُدوَّر إلى الأعلى = {{v2}} وحدة", {
            v0: dz(fixed),
            v1: dz(margin),
            v2: dz(units),
          }),
          say("رقم الأعمال = {{v0}} × {{v1}} = {{v2}} دج", {
            v0: dz(units),
            v1: dz(price),
            v2: dz(units * price),
          }),
        ],
      };
    },
  },
  {
    id: "payslip",
    title: "من الأجر الخام إلى الصافي",
    about: "اقتطاع CNAS وIRG على الأجور.",
    level: 2,
    make: (rand, say) => {
      const gross = pick(rand, [
        between(rand, 24000, 32500, 500),
        between(rand, 33000, 38000, 500),
        between(rand, 39000, 95000, 500),
        between(rand, 96000, 190000, 1000),
      ]);
      const p = calcPayrollLine({ employeeName: "", grossSalary: gross });
      const scale = roundDzd(irgFromBareme(p.taxableBase));
      const steps = [
        say("CNAS = {{v0}} × 9% = {{v1}} دج", { v0: dz(gross), v1: dz(p.cnasEmployee) }),
        say("الأساس الخاضع للضريبة = {{v0}} دج", { v0: dz(p.taxableBase) }),
      ];
      if (p.taxableBase <= 30000) {
        steps.push(say("الأساس لا يتجاوز 30 000 دج: الأجر معفى من IRG."));
      } else {
        const abatement = Math.min(1500, Math.max(1000, roundDzd(scale * 0.4)));
        steps.push(
          say("IRG حسب السلم = {{v0}} دج", { v0: dz(scale) }),
          say("التخفيض 40%، بين 1 000 و1 500 دج = {{v0}} دج", { v0: dz(abatement) }),
        );
        if (p.taxableBase <= 35000) {
          steps.push(
            say("بين 30 000 و35 000 دج تخفيض ثانٍ: IRG = (الباقي × 137 ÷ 51) − (27 925 ÷ 8)"),
          );
        }
        steps.push(say("IRG المقتطع = {{v0}} دج", { v0: dz(calcIrgFromTaxable(p.taxableBase)) }));
      }
      steps.push(
        say("الصافي = {{v0}} − {{v1}} − {{v2}} = {{v3}} دج", {
          v0: dz(gross),
          v1: dz(p.cnasEmployee),
          v2: dz(p.irg),
          v3: dz(p.netSalary),
        }),
      );
      return {
        story: [say("عامل أجره الخام في الشهر {{v0}} دج.", { v0: dz(gross) })],
        fields: [
          { id: "cnas", label: "حصة العامل في CNAS", answer: p.cnasEmployee },
          { id: "base", label: "الأساس الخاضع للضريبة", answer: p.taxableBase },
          { id: "irg", label: "IRG المقتطع", answer: p.irg },
          { id: "net", label: "الأجر الصافي", answer: p.netSalary },
        ],
        steps,
      };
    },
  },
  {
    id: "tva_month",
    title: "TVA الشهر",
    about: "ما يُدفع، أو الرصيد الذي ينتقل إلى الشهر القادم.",
    level: 2,
    make: (rand, say) => {
      const sales = between(rand, 200000, 3000000, 10000);
      const purchases = between(rand, 100000, 3000000, 10000);
      const credit = rand() < 0.5 ? between(rand, 5000, 80000, 1000) : 0;
      const g = calcG50({
        year: 2026,
        month: 3,
        tvaLines: [
          { label: "v", baseHt: sales, rateKey: "standard", type: "collectee" },
          { label: "a", baseHt: purchases, rateKey: "standard", type: "deductible" },
        ],
        payrollLines: [],
        tlsActivity: "none",
        tlsBase: 0,
        ibsRegime: "standard",
        ibsBase: 0,
        tvaCreditCarried: credit,
      }).tva;
      return {
        story: [
          say("مبيعات الشهر {{v0}} دج خارج الرسم، ومشترياته {{v1}} دج، وكلها بمعدل 19%.", {
            v0: dz(sales),
            v1: dz(purchases),
          }),
          credit
            ? say("رصيد TVA المنقول من الشهر الماضي: {{v0}} دج.", { v0: dz(credit) })
            : say("لا يوجد رصيد منقول من الشهر الماضي."),
        ],
        fields: [
          { id: "collected", label: "TVA المحصّلة", answer: g.collectee },
          { id: "deductible", label: "TVA القابلة للاسترجاع", answer: g.deductible },
          { id: "pay", label: "TVA الواجب دفعها", answer: g.net },
          { id: "carry", label: "الرصيد المنقول إلى الشهر القادم", answer: g.creditToCarry },
        ],
        steps: [
          say("المحصّلة = {{v0}} × 19% = {{v1}} دج", { v0: dz(sales), v1: dz(g.collectee) }),
          say("القابلة للاسترجاع = {{v0}} × 19% = {{v1}} دج", {
            v0: dz(purchases),
            v1: dz(g.deductible),
          }),
          say("الفرق بعد الرصيد السابق = {{v0}} دج", {
            v0: dz(roundDzd(g.collectee - g.deductible - credit)),
          }),
          g.net > 0
            ? say("الفرق موجب: يُدفع مع G50 قبل 20 من الشهر الموالي.")
            : say("الفرق سالب أو معدوم: لا شيء يُدفع، والباقي رصيد للشهر القادم."),
        ],
      };
    },
  },
  {
    id: "depreciation",
    title: "الاهتلاك الخطي",
    about: "قسط السنة والقيمة المحاسبية الصافية.",
    level: 2,
    make: (rand, say) => {
      const cost = between(rand, 200000, 6000000, 50000);
      const years = pick(rand, [4, 5, 8, 10]);
      const month = between(rand, 1, 12, 1);
      const d = calcAnnualDepreciation(cost, years, month);
      return {
        story: [
          say("تجهيز كلفته {{v0}} دج، مدة استعماله {{v1}} سنوات.", { v0: dz(cost), v1: years }),
          say("دخل الخدمة في أول يوم من الشهر {{v0}}.", { v0: month }),
        ],
        fields: [
          { id: "full", label: "قسط سنة كاملة", answer: d.full },
          { id: "first", label: "قسط السنة الأولى", answer: d.first },
          { id: "book", label: "القيمة الصافية في نهاية السنة الثانية", answer: d.bookAfterTwo },
        ],
        steps: [
          say("القسط السنوي = {{v0}} ÷ {{v1}} = {{v2}} دج", {
            v0: dz(cost),
            v1: years,
            v2: dz(d.full),
          }),
          say("السنة الأولى: {{v0}} شهراً من 12 = {{v1}} دج", { v0: d.months, v1: dz(d.first) }),
          say("القيمة الصافية = {{v0}} − {{v1}} − {{v2}} = {{v3}} دج", {
            v0: dz(cost),
            v1: dz(d.first),
            v2: dz(d.full),
            v3: dz(d.bookAfterTwo),
          }),
        ],
      };
    },
  },
  {
    id: "ifu",
    title: "الضريبة الجزافية الوحيدة",
    about: "IFU على رقم الأعمال، والدفع على ثلاث مرات.",
    level: 2,
    make: (rand, say) => {
      const activity = pick(rand, ["goods", "services", "auto"] as const satisfies IfuActivity[]);
      const turnover = between(rand, 150000, activity === "auto" ? 5000000 : 8000000, 50000);
      const r = calcIfu(turnover, activity);
      const names = {
        goods: "إنتاج وبيع السلع",
        services: "خدمات",
        auto: "مقاول ذاتي",
      };
      return {
        story: [
          say("مؤسسة خاضعة للضريبة الجزافية، نشاطها: {{v0}}.", { v0: say(names[activity]) }),
          say("رقم أعمال السنة {{v0}} دج.", { v0: dz(turnover) }),
        ],
        fields: [
          { id: "due", label: "الضريبة الواجبة", answer: r.due },
          {
            id: "first",
            label: r.atMinimum ? "ما يُدفع قبل 30 جوان" : "الدفعة الأولى إذا قُسّمت (50%)",
            answer: r.instalments[0].amount,
          },
        ],
        steps: [
          say("{{v0}} × {{v1}} = {{v2}} دج", {
            v0: dz(turnover),
            v1: percent(r.rate),
            v2: dz(r.computed),
          }),
          r.atMinimum
            ? say("النتيجة أقل من الحد الأدنى: تُدفع {{v0}} دج مرة واحدة.", { v0: dz(r.minimum) })
            : say("النتيجة أكبر من الحد الأدنى ({{v0}} دج): تبقى كما هي.", { v0: dz(r.minimum) }),
          r.atMinimum
            ? say("الحد الأدنى لا يُقسَّم.")
            : say("50% مع التصريح G12، ثم 25% في سبتمبر و25% في ديسمبر."),
        ],
      };
    },
  },
  {
    id: "ibs",
    title: "الضريبة على أرباح الشركات",
    about: "المعدل حسب النشاط، ثم المبلغ.",
    level: 3,
    make: (rand, say) => {
      const regime = pick(rand, [
        "production",
        "construction",
        "standard",
      ] as const satisfies IbsRegime[]);
      const profit = between(rand, 300000, 12000000, 10000);
      const add = between(rand, 0, 400000, 10000);
      const rate = IBS_RATES[regime];
      const base = profit + add;
      const names = {
        production: "إنتاج السلع",
        construction: "البناء والأشغال العمومية",
        standard: "التجارة",
      };
      return {
        story: [
          say("شركة نشاطها: {{v0}}. ربحها المحاسبي قبل الضريبة {{v1}} دج.", {
            v0: say(names[regime]),
            v1: dz(profit),
          }),
          say("فيه مصاريف غير قابلة للخصم جبائياً بمبلغ {{v0}} دج.", { v0: dz(add) }),
        ],
        fields: [
          { id: "base", label: "الربح الجبائي", answer: base },
          {
            id: "rate",
            label: "معدل IBS",
            answer: `${Math.round(rate * 100)}%`,
            options: ["19%", "23%", "26%"],
          },
          { id: "ibs", label: "مبلغ IBS", answer: roundDzd(base * rate) },
        ],
        steps: [
          say("الربح الجبائي = {{v0}} + {{v1}} = {{v2}} دج", {
            v0: dz(profit),
            v1: dz(add),
            v2: dz(base),
          }),
          say("المعدلات: 19% للإنتاج، 23% للبناء والأشغال العمومية، 26% للباقي."),
          say("IBS = {{v0}} × {{v1}} = {{v2}} دج", {
            v0: dz(base),
            v1: percent(rate),
            v2: dz(roundDzd(base * rate)),
          }),
        ],
      };
    },
  },
  {
    id: "bfr",
    title: "رأس المال العامل والاحتياج",
    about: "FR وBFR والخزينة الصافية من الميزانية.",
    level: 3,
    make: (rand, say) => {
      const fixed = between(rand, 1000000, 9000000, 100000);
      const permanent = fixed + between(rand, -500000, 3000000, 50000);
      const stock = between(rand, 200000, 3000000, 50000);
      const clients = between(rand, 100000, 2500000, 50000);
      const suppliers = between(rand, 100000, 2500000, 50000);
      const fr = permanent - fixed;
      const bfr = stock + clients - suppliers;
      return {
        story: [
          say("الأموال الدائمة {{v0}} دج، والأصول الثابتة {{v1}} دج.", {
            v0: dz(permanent),
            v1: dz(fixed),
          }),
          say("المخزون {{v0}} دج، الزبائن {{v1}} دج، الموردون {{v2}} دج.", {
            v0: dz(stock),
            v1: dz(clients),
            v2: dz(suppliers),
          }),
          say("اكتب النتيجة السالبة بعلامة ناقص."),
        ],
        fields: [
          { id: "fr", label: "رأس المال العامل (FR)", answer: fr },
          { id: "bfr", label: "احتياج رأس المال العامل (BFR)", answer: bfr },
          { id: "cash", label: "الخزينة الصافية", answer: fr - bfr },
        ],
        steps: [
          say("FR = الأموال الدائمة − الأصول الثابتة = {{v0}} دج", { v0: dz(fr) }),
          say("BFR = المخزون + الزبائن − الموردون = {{v0}} دج", { v0: dz(bfr) }),
          say("الخزينة الصافية = FR − BFR = {{v0}} دج", { v0: dz(fr - bfr) }),
        ],
      };
    },
  },
];

/** Reads a number typed by hand: spaces, Arabic digits, comma or point. Null when it is not one. */
export function readNumber(value: string): number | null {
  const clean = value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s\u00a0\u202f\u2066\u2069]/g, "")
    .replace(/[٫,]/g, ".")
    .replace(/−/g, "-");
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null;
  return Number(clean);
}

export function isRight(field: Field, given: string): boolean {
  if (typeof field.answer === "string") return given.trim() === field.answer;
  const n = readNumber(given);
  return n !== null && Math.abs(n - field.answer) <= (field.exact ? 0 : 1);
}
