import { tr } from "@/lib/tr";

/** The words shown for the short codes kept in the database and in saved reports. */
const WORDS: Record<string, string> = {
  critical: "حرج",
  warning: "تحذير",
  info: "للعلم",
  high: "مرتفع",
  medium: "متوسط",
  low: "منخفض",
  strong: "قوي",
  needs_work: "يحتاج عملاً",
  incubator_1275: "مسار الحاضنة (القرار 1275)",
  cde: "مسار مركز تطوير المقاولاتية",
  both_review: "المساران ممكنان، قارن بينهما",
  pending: "قادم",
  overdue: "متأخر",
  done: "تم",
  liquidity: "السيولة",
  collection: "التحصيل",
  suppliers: "الموردون",
  tax: "جباية",
  social: "ضمان اجتماعي",
  legal: "قانوني",
  monthly: "كل شهر",
  quarterly: "كل ثلاثة أشهر",
  yearly: "كل سنة",
  annual: "كل سنة",
  once: "مرة واحدة",
};

export const codeWord = (code: string | null | undefined): string => {
  if (!code) return "—";
  return WORDS[code] ? tr(WORDS[code]) : code;
};
