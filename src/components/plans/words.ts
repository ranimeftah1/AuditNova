import type { Months } from "@/lib/plans";

/** Words shared by the member's page and the admin's. */
export const MONTH_NAMES: Record<Months, string> = {
  1: "شهر واحد",
  3: "ثلاثة أشهر",
  6: "ستة أشهر",
  12: "سنة",
};
export const REQUEST_STATES: Record<string, string> = {
  pending: "ينتظر التحقق",
  approved: "فُعّل",
  refused: "لم يُقبل",
  canceled: "ألغاه صاحبه",
};
