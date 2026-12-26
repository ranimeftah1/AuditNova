import { dz } from "@/lib/dz";
import { currentLang, dateLocale, tr } from "@/lib/tr";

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

/** An amount with its currency, written the same way on every page: 12 500 دج. */
export const fmtMoney = (n: number) => tr("{{v0}} دج", { v0: dz(Math.round(n)) });

/** The comma of the current language, with its space. */
export const comma = () => (currentLang() === "ar" ? "، " : ", ");

/** Joins short facts of one line: "مكتب، نخلة تك" / "Bureau, Nakhla Tech". */
export const joinFacts = (parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(comma());
