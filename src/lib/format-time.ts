import { currentLang, dateLocale } from "@/lib/tr";

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "قبل ساعتين", "il y a 3 jours", "yesterday" — in the current language. */
export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  const rtf = new Intl.RelativeTimeFormat(dateLocale(), { numeric: "auto" });
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.trunc(seconds / size), unit);
  }
  return rtf.format(0, "second");
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(dateLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(dateLocale(), {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(dateLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

/** "ديسمبر 2026" */
export const fmtMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString(dateLocale(), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export const fmtMoney = (n: number) =>
  new Intl.NumberFormat(dateLocale(), {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(n);

/** Joins short facts of one line: "مكتب، نخلة تك" / "Bureau, Nakhla Tech". */
export const joinFacts = (parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(currentLang() === "ar" ? "، " : ", ");
