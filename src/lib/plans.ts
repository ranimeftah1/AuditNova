import { z } from "zod";
import type { AccountType } from "@/lib/account-types";

/**
 * The plans. One paid plan for each kind of account that earns money, free for
 * studying and for investing. Prices, payment details and the day the limits
 * start are typed in the admin panel (`platform_settings`); this file only
 * holds what each plan contains.
 *
 * A plan limits how much is added in a month and how often the assistant
 * answers. It never closes a page or data that is already there.
 */

export const PAID_PLANS = ["project", "business", "office"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
export type PlanId = "free" | "academic" | "investor" | PaidPlan;

/** null means no limit. */
export type Limits = {
  assistant: number;
  invoices: number | null;
  payslips: number | null;
  clients: number | null;
};
export type LimitKind = "invoices" | "payslips" | "clients";

export type Plan = { name: string; who: string; features: string[]; limits: Limits };

export const PLANS: Record<PlanId, Plan> = {
  free: {
    name: "المجانية",
    who: "ما يبقى لك بعد التجربة، دون أجل",
    features: [
      "كل صفحات حسابك وكل ما سجّلته من قبل",
      "المجتمع والغرف والرسائل والمستندات",
      "كمية محدودة كل شهر من الفواتير والكشوف",
    ],
    limits: { assistant: 5, invoices: 10, payslips: 3, clients: 2 },
  },
  academic: {
    name: "أكاديمي",
    who: "طالب، باحث أو أستاذ",
    features: [
      "مسار التخرج بكل أدواته: بحث، مؤسسة أو براءة اختراع",
      "التمارين والمؤسسة التدريبية",
      "الدورات والاختبارات",
      "الإشراف على المذكرات للأساتذة",
    ],
    limits: { assistant: 15, invoices: null, payslips: null, clients: null },
  },
  project: {
    name: "مشروع",
    who: "مؤسسة ناشئة أو مؤسسة مصغّرة",
    features: [
      "المذكرة ونموذج العمل والخطة المالية لخمس سنوات",
      "عروضك أمام المستثمرين وغرفة ملفات لكل واحد منهم",
      "الفواتير والأجور والتصريحات والقيود التلقائية",
    ],
    limits: { assistant: 20, invoices: 60, payslips: 10, clients: null },
  },
  business: {
    name: "مؤسسة",
    who: "مؤسسة صغيرة أو متوسطة",
    features: [
      "فواتير وكشوف أجر دون حد",
      "محاسبك يعمل على ملفك من حسابه",
      "آجالك وضريبتك السنوية، والمؤشرات والمخاطر والرقابة",
    ],
    limits: { assistant: 30, invoices: null, payslips: null, clients: null },
  },
  office: {
    name: "مكتب محاسبة",
    who: "محاسب، مدقق أو مستشار",
    features: [
      "ملفات زبائن دون حد، وآجالها كلها في قائمة واحدة",
      "تصاريح كل زبون وأجوره وقيوده من حسابك",
      "موافقة الزبون على كل تصريح، وسجل بكل تغيير",
    ],
    limits: { assistant: 50, invoices: null, payslips: null, clients: null },
  },
  investor: {
    name: "مستثمر",
    who: "مستثمر أو ممول",
    features: [
      "اكتشاف الفرص وتقييمها ومقارنتها",
      "العناية الواجبة على وثائق المؤسسة",
      "متابعة المحفظة ونتائجها",
    ],
    limits: { assistant: 15, invoices: null, payslips: null, clients: null },
  },
};

export const isPaid = (plan: PlanId): plan is PaidPlan =>
  (PAID_PLANS as readonly string[]).includes(plan);

/** The plan made for an account. It follows the kind of account, so nobody picks a wrong one. */
export function planOf(type: AccountType | string | null, subtype: string | null): PlanId {
  if (type === "academic") return "academic";
  if (type === "investor") return "investor";
  if (type === "professional") return "office";
  return subtype === "SME" ? "business" : "project";
}

const price = z.number().int().min(0).max(1_000_000);
const words = (max: number) => z.string().trim().max(max).default("");
/** What the admin types. An empty first day of the limits means: not decided yet, nothing is limited. */
export const settingsSchema = z.object({
  /** One month, in dinars. */
  prices: z.object({ project: price, business: price, office: price }),
  /** A year costs this many months. */
  yearMonths: z.number().int().min(6).max(12),
  limitsFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  payment: z.object({ ccp: words(60), rip: words(60), holder: words(120), note: words(600) }),
});
export type PlanSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: PlanSettings = {
  prices: { project: 1200, business: 2900, office: 4900 },
  yearMonths: 10,
  limitsFrom: null,
  payment: { ccp: "", rip: "", holder: "", note: "" },
};

export const MONTH_CHOICES = [1, 3, 6, 12] as const;
export type Months = (typeof MONTH_CHOICES)[number];

export const amountFor = (
  plan: PaidPlan,
  months: Months,
  s: Pick<PlanSettings, "prices" | "yearMonths">,
) => s.prices[plan] * (months === 12 ? s.yearMonths : months);

/** The first moment of the limits, at midnight in Algeria. */
const startOf = (s: Pick<PlanSettings, "limitsFrom">) =>
  s.limitsFrom === null ? null : new Date(`${s.limitsFrom}T00:00:00+01:00`);

export const limitsOn = (s: Pick<PlanSettings, "limitsFrom">, now = new Date()) => {
  const start = startOf(s);
  return start !== null && now >= start;
};

/** Nobody is asked to pay while no first day is decided. */
export const salesOpen = (s: Pick<PlanSettings, "limitsFrom">) => s.limitsFrom !== null;

export type SubscriptionRow = {
  status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
} | null;

export type Entitlement = {
  /** The plan whose limits apply now. */
  plan: PlanId;
  /** The plan made for this account. */
  own: PlanId;
  state: "included" | "open" | "trial" | "active" | "free";
  until: string | null;
};

/** What an account may do today, from its kind, its subscription and the settings. */
export function entitlementOf(
  account: { type: string | null; subtype: string | null },
  sub: SubscriptionRow,
  settings: Pick<PlanSettings, "limitsFrom">,
  now = new Date(),
): Entitlement {
  const own = planOf(account.type, account.subtype);
  if (!isPaid(own)) return { plan: own, own, state: "included", until: null };
  const ahead = (iso: string | null | undefined) => (iso ? new Date(iso) > now : false);
  if (sub?.status === "active" && (!sub.current_period_end || ahead(sub.current_period_end))) {
    return { plan: own, own, state: "active", until: sub.current_period_end };
  }
  if (!limitsOn(settings, now)) {
    return { plan: own, own, state: "open", until: settings.limitsFrom };
  }
  if (sub?.status === "trialing" && ahead(sub.trial_ends_at)) {
    return { plan: own, own, state: "trial", until: sub.trial_ends_at };
  }
  return { plan: "free", own, state: "free", until: null };
}

/**
 * The day a paid period ends. It adds to what is left of the current one, and
 * never counts the days when everything was open to everybody.
 */
export function periodEnd(
  months: number,
  currentEnd: string | null,
  settings: Pick<PlanSettings, "limitsFrom">,
  now = new Date(),
): Date {
  const from = [now, startOf(settings), currentEnd ? new Date(currentEnd) : null];
  const end = new Date(Math.max(...from.map((d) => d?.getTime() ?? 0)));
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  // 31 January plus one month is the last day of February, not the 3rd of March.
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, last));
  return end;
}
