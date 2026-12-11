import { trDeep, dateLocale } from "@/lib/tr";
/** Arabic labels shared by the admin pages. */

export const ACCOUNT_TYPE_LABELS: Record<string, string> = trDeep({
  enterprise: "مؤسسة",
  professional: "مهني",
  academic: "أكاديمي",
  investor: "مستثمر",
});

export { SUBTYPES } from "@/lib/account-types";

export const PLAN_LABELS: Record<string, string> = trDeep({
  free: "مجاني",
  monthly: "شهري",
  annual: "سنوي",
});

export const STATUS_LABELS: Record<string, string> = trDeep({
  trialing: "فترة تجريبية",
  active: "نشط",
  past_due: "متأخر الدفع",
  canceled: "ملغى",
});

export const ENROLLMENT_LABELS: Record<string, string> = trDeep({
  pending: "قيد الانتظار",
  approved: "مقبول",
  rejected: "مرفوض",
  completed: "مكتمل",
});

export const ROLE_LABELS: Record<string, string> = trDeep({
  admin: "أدمين",
  instructor: "أستاذ",
  user: "مستخدم",
});

export function label(map: Record<string, string>, key: string | null | undefined) {
  if (!key) return "—";
  return map[key] ?? key;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(dateLocale(), {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
