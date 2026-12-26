import { monthEnd, periodKey } from "@/lib/tax/journal";

/**
 * The calendar of a company: which returns are due, when, and the text that says
 * so. Dates are the normal ones of 2026; the tax office often extends them, so the
 * page always sends the reader to its announcements. Nothing here is stored.
 */

export const LEGAL_FORMS = ["person", "eurl", "sarl", "spa", "spas", "snc", "other"] as const;
export type LegalForm = (typeof LEGAL_FORMS)[number];
export const FORM_NAMES: Record<LegalForm, string> = {
  person: "شخص طبيعي",
  eurl: "EURL",
  sarl: "SARL",
  spa: "SPA",
  spas: "SPAS",
  snc: "SNC",
  other: "شكل آخر",
};

export const TAX_REGIMES = ["real", "simplified", "ifu", "auto"] as const;
export type TaxRegime = (typeof TAX_REGIMES)[number];
export const REGIME_NAMES: Record<TaxRegime, string> = {
  real: "النظام الحقيقي",
  simplified: "النظام المبسّط للمهن غير التجارية",
  ifu: "الضريبة الجزافية الوحيدة (IFU)",
  auto: "المقاول الذاتي",
};

/** What each regime means for the owner, in one line. */
export const REGIME_HELP: Record<TaxRegime, string> = {
  real: "TVA على مبيعاتك، وتصريح G50 كل شهر.",
  simplified: "للمهن الحرة مثل الطبيب والمحامي: تصريح G50 كل ثلاثة أشهر.",
  ifu: "ضريبة واحدة: 5% على البيع والإنتاج و12% على الخدمات، حتى 8 ملايين دج في السنة. فواتيرك دون TVA.",
  auto: "0,5% من رقم الأعمال، حتى 5 ملايين دج في السنة. فواتيرك دون TVA.",
};

export const isIfu = (regime: string | null | undefined) => regime === "ifu" || regime === "auto";

export type TaxProfile = {
  form: LegalForm | null;
  regime: TaxRegime | null;
  workers: number;
};

export type Deadline = {
  /** Also the key of the tick kept in the database. */
  key: string;
  /** Arabic text with placeholders, translated where it is shown. */
  title: string;
  vars?: Record<string, string>;
  due: string;
  ref: string;
  to: string | null;
};

type Rule = {
  applies: (p: TaxProfile) => boolean;
  /** Every date of the rule that falls in this year. */
  inYear: (year: number) => Deadline[];
};

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
/** Thirty days after the end of a month: how the social security counts. */
function thirtyDaysAfter(year: number, month: number): string {
  const end = new Date(`${monthEnd(year, month)}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 30);
  return end.toISOString().slice(0, 10);
}
const monthBefore = (y: number, m: number): [number, number] =>
  m === 1 ? [y - 1, 12] : [y, m - 1];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
/** The quarter that ended just before this month. */
const QUARTER_ENDS: [month: number, quarter: number][] = [
  [1, 4],
  [4, 1],
  [7, 2],
  [10, 3],
];

const isCompany = (p: TaxProfile) => p.form !== null && p.form !== "person";
const onBooks = (p: TaxProfile) => p.regime === "real" || p.regime === "simplified";

const yearly =
  (
    id: string,
    month: number,
    day: number,
    title: string,
    ref: string,
    to: string | null,
    back = 1,
  ): Rule["inYear"] =>
  (year) => [
    {
      key: `${id}-${year - back}`,
      title,
      vars: { v0: String(year - back) },
      due: iso(year, month, day),
      ref,
      to,
    },
  ];

const RULES: Rule[] = [
  {
    applies: (p) => p.regime === "real",
    inYear: (year) =>
      MONTHS.map((m) => {
        const [y, before] = monthBefore(year, m);
        return {
          key: `g50-${periodKey(y, before)}`,
          title: "تصريح G50، {{v0}}",
          vars: { v0: periodKey(y, before) },
          due: iso(year, m, 20),
          ref: "CTCA 76 – CIDTA 129",
          to: "/dashboard/g50",
        };
      }),
  },
  {
    // Simplified books file by quarter; a flat-rate employer files the tax withheld on wages.
    applies: (p) => p.regime === "simplified" || (isIfu(p.regime) && p.workers > 0),
    inYear: (year) =>
      QUARTER_ENDS.map(([m, q]) => ({
        key: `g50t-${q === 4 ? year - 1 : year}-${q}`,
        title: "تصريح G50 للثلاثي {{v0}} من {{v1}}",
        vars: { v0: String(q), v1: String(q === 4 ? year - 1 : year) },
        due: iso(year, m, 20),
        ref: "CIDTA 129",
        to: "/dashboard/g50",
      })),
  },
  {
    applies: (p) => onBooks(p) && isCompany(p),
    inYear: (year) =>
      (
        [
          [3, "1"],
          [6, "2"],
          [11, "3"],
        ] as const
      ).map(([m, n]) => ({
        key: `ibs-${year}-${n}`,
        title: "التسبيق {{v0}} على IBS لسنة {{v1}}",
        vars: { v0: n, v1: String(year) },
        due: iso(year, m, 20),
        ref: "CIDTA 356",
        to: "/dashboard/annual-tax",
      })),
  },
  {
    applies: (p) => onBooks(p) && p.form === "person",
    inYear: (year) =>
      (
        [
          [3, "1"],
          [6, "2"],
        ] as const
      ).map(([m, n]) => ({
        key: `irg-${year}-${n}`,
        title: "التسبيق {{v0}} على IRG لسنة {{v1}}",
        vars: { v0: n, v1: String(year) },
        due: iso(year, m, 20),
        ref: "CIDTA 355",
        to: null,
      })),
  },
  {
    applies: (p) => onBooks(p) && isCompany(p),
    inYear: yearly(
      "g4",
      4,
      30,
      "التصريح السنوي G4 (IBS) لسنة {{v0}}",
      "CIDTA 151",
      "/dashboard/annual-tax",
    ),
  },
  {
    applies: (p) => p.regime === "real" && p.form === "person",
    inYear: yearly("g11", 4, 30, "التصريح السنوي G11 (BIC) لسنة {{v0}}", "CIDTA 18", null),
  },
  {
    applies: (p) => p.regime === "simplified",
    inYear: yearly("g13", 4, 30, "التصريح السنوي G13 (BNC) لسنة {{v0}}", "CIDTA 28", null),
  },
  {
    applies: (p) => onBooks(p) && p.form === "person",
    inYear: yearly("g1", 4, 30, "تصريح الدخل الإجمالي G1 لسنة {{v0}}", "CIDTA 99", null),
  },
  {
    applies: onBooks,
    inYear: yearly(
      "solde",
      5,
      20,
      "رصيد التصفية للضريبة على أرباح {{v0}}",
      "CIDTA 356",
      "/dashboard/annual-tax",
    ),
  },
  {
    applies: (p) => onBooks(p) && p.workers > 0,
    inYear: yearly(
      "g29",
      4,
      30,
      "كشف الأجور السنوي G29 لسنة {{v0}}",
      "CIDTA 75",
      "/dashboard/payroll",
    ),
  },
  {
    applies: (p) => isIfu(p.regime),
    inYear: (year) => [
      ...yearly(
        "g12bis",
        1,
        20,
        "التصريح النهائي G12 bis لسنة {{v0}}",
        "CIDTA 282 quater",
        "/dashboard/ifu",
      )(year),
      ...yearly(
        "g12",
        6,
        30,
        "التصريح التقديري G12 لسنة {{v0}} مع الدفعة الأولى",
        "CPF 1 – CIDTA 365",
        "/dashboard/ifu",
        0,
      )(year),
      ...yearly(
        "ifu2",
        9,
        15,
        "الدفعة الثانية من IFU لسنة {{v0}} (25%)",
        "CIDTA 365",
        "/dashboard/ifu",
        0,
      )(year),
      ...yearly(
        "ifu3",
        12,
        15,
        "الدفعة الثالثة من IFU لسنة {{v0}} (25%)",
        "CIDTA 365",
        "/dashboard/ifu",
        0,
      )(year),
    ],
  },
  {
    applies: (p) => p.workers > 9,
    inYear: (year) =>
      MONTHS.map((m) => ({
        key: `cnas-${periodKey(year, m)}`,
        title: "اشتراكات CNAS، {{v0}}",
        vars: { v0: periodKey(year, m) },
        due: thirtyDaysAfter(year, m),
        ref: "القانون 83-14، المادة 21",
        to: "/dashboard/payroll",
      })),
  },
  {
    applies: (p) => p.workers > 0 && p.workers < 10,
    inYear: (year) =>
      [3, 6, 9, 12].map((m) => ({
        key: `cnast-${year}-${m / 3}`,
        title: "اشتراكات CNAS للثلاثي {{v0}} من {{v1}}",
        vars: { v0: String(m / 3), v1: String(year) },
        due: thirtyDaysAfter(year, m),
        ref: "القانون 83-14، المادة 21",
        to: "/dashboard/payroll",
      })),
  },
  {
    applies: (p) => p.workers > 0,
    inYear: (year) => [
      {
        key: `das-${year}`,
        title: "التصريح السنوي بالأجور والعمال (DAS) لسنة {{v0}}",
        vars: { v0: String(year) },
        due: thirtyDaysAfter(year, 12),
        ref: "القانون 83-14، المادة 14",
        to: "/dashboard/payroll",
      },
    ],
  },
  {
    // The directors of an SPA are paid as employees; everybody else pays for themselves.
    applies: (p) => p.regime !== null && p.form !== "spa",
    inYear: yearly(
      "casnos",
      6,
      30,
      "اشتراك CASNOS لسنة {{v0}}",
      "المرسوم التنفيذي 15-289",
      null,
      0,
    ),
  },
  {
    applies: isCompany,
    inYear: (year) => [
      ...yearly(
        "agm",
        6,
        30,
        "الجمعية العامة للمصادقة على حسابات {{v0}}",
        "القانون التجاري 584 و676",
        null,
      )(year),
      ...yearly("cnrc", 7, 31, "إيداع حسابات {{v0}} لدى CNRC", "القانون التجاري 717", null)(year),
    ],
  },
];

/** The deadlines between two days, soonest first. */
export function deadlinesFor(profile: TaxProfile, from: string, to: string): Deadline[] {
  const years: number[] = [];
  // A date set by the end of one year can fall in the next one.
  for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)); y++) years.push(y);
  return RULES.filter((r) => r.applies(profile))
    .flatMap((r) => years.flatMap(r.inYear))
    .filter((d) => d.due >= from && d.due <= to)
    .sort((a, b) => a.due.localeCompare(b.due) || a.key.localeCompare(b.key));
}

export type DeadlineState = "done" | "late" | "soon" | "later";
export function deadlineState(due: string, done: boolean, today: string): DeadlineState {
  if (done) return "done";
  const days = Math.round((Date.parse(due) - Date.parse(today)) / 86_400_000);
  return days < 0 ? "late" : days <= 10 ? "soon" : "later";
}

/** Friday or Saturday: the offices are closed, so it is filed before. */
export const isRestDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`).getUTCDay();
  return d === 5 || d === 6;
};

// ---------------------------------------------------------------- one company's list

/** The kind of a deadline: `g50` for `g50-2026-11`. */
export const ruleOf = (key: string) => key.split("-")[0];
/** The mark that hides a kind of deadline: "this does not concern us". */
export const hideKey = (rule: string) => `off-${rule}`;

/** How a hidden kind is named in the list where it can be shown again. */
export const RULE_NAMES: Record<string, string> = {
  g50: "G50",
  g50t: "G50 كل ثلاثة أشهر",
  ibs: "تسبيقات IBS",
  irg: "تسبيقات IRG",
  g4: "G4",
  g11: "G11",
  g13: "G13",
  g1: "G1",
  solde: "رصيد التصفية",
  g29: "G29",
  g12bis: "G12 bis",
  g12: "G12",
  ifu2: "الدفعة الثانية من IFU",
  ifu3: "الدفعة الثالثة من IFU",
  cnas: "CNAS",
  cnast: "CNAS",
  das: "DAS",
  casnos: "CASNOS",
  agm: "الجمعية العامة",
  cnrc: "إيداع الحسابات لدى CNRC",
};

export type DeadlineMark = { key: string; done_on: string };
export type CompanyCalendar = {
  ownerId: string;
  name: string;
  profile: TaxProfile;
  /** The day the company opened its card here: what was due before is not our business. */
  since: string;
  marks: DeadlineMark[];
};
export type AgendaItem = Deadline & { state: DeadlineState; doneOn: string | null };

const shift = (day: string, days: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
/** A missed date is shown for two months, then the list lets it go. */
const LATE_DAYS = 60;

export function agendaOf(
  c: Pick<CompanyCalendar, "profile" | "since" | "marks">,
  today: string,
  ahead: number,
): { items: AgendaItem[]; hidden: string[] } {
  const done = new Map(c.marks.map((m) => [m.key, m.done_on]));
  const floor = shift(today, -LATE_DAYS);
  const from = c.since > floor ? c.since : floor;
  const all = deadlinesFor(c.profile, from, shift(today, ahead));
  const off = (rule: string) => done.has(hideKey(rule));
  return {
    items: all
      .filter((d) => !off(ruleOf(d.key)))
      .map((d) => {
        const doneOn = done.get(d.key) ?? null;
        return { ...d, doneOn, state: deadlineState(d.due, doneOn !== null, today) };
      }),
    hidden: Object.keys(RULE_NAMES).filter(
      (rule) =>
        off(rule) &&
        deadlinesFor(c.profile, today, shift(today, 366)).some((d) => ruleOf(d.key) === rule),
    ),
  };
}

/** Late, or due within ten days. */
export const pressing = (items: AgendaItem[]) =>
  items.filter((d) => d.state === "late" || d.state === "soon");
