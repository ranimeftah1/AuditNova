import type { Months } from "@/lib/plans";
import { tr } from "@/lib/tr";

/** Words shared by the member's page and the admin's. */
export const MONTH_NAMES: Record<Months, string> = {
  1: "شهر واحد",
  3: "ثلاثة أشهر",
  6: "ستة أشهر",
  12: "سنة",
};
/** What a year saves, said the way Arabic counts one, two and more months. */
export const yearSaving = (yearMonths: number): string | null => {
  const n = 12 - yearMonths;
  if (n <= 0) return null;
  if (n === 1) return tr("توفّر ثمن شهر");
  if (n === 2) return tr("توفّر ثمن شهرين");
  return tr("توفّر ثمن {{v0}} أشهر", { v0: n });
};
export const REQUEST_STATES: Record<string, string> = {
  pending: "ينتظر التحقق",
  approved: "فُعّل",
  refused: "لم يُقبل",
  canceled: "ألغاه صاحبه",
};
