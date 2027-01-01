import type { BookEntry } from "@/lib/books.functions";

/**
 * The digital copy of the entries an inspector asks for on the first visit (code des
 * procédures fiscales, art. 20 ter, years 2027 and after). No official format was
 * published when this was written: one line for each movement, in plain CSV, with what
 * the commercial code asks of a journal. It opens without this application.
 */

export const ENTRY_HEAD = [
  "N° écriture",
  "Journal",
  "Date",
  "Pièce",
  "Compte",
  "Intitulé du compte",
  "Libellé",
  "Débit",
  "Crédit",
  "Mois clôturé le",
];

/** VE sales, AC purchases, BQ bank, CA cash, PA wages, OD the rest. */
export function journalOf(e: Pick<BookEntry, "source" | "lines">): string {
  const has = (code: string) => e.lines.some((l) => l.account_code.startsWith(code));
  if (e.source === "invoice") return has("411") ? "VE" : "AC";
  if (e.source === "payment") return has("53") ? "CA" : "BQ";
  if (e.source === "payroll") return "PA";
  return "OD";
}

const cell = (v: string | number) => {
  const s = String(v);
  // A leading sign would be read as a formula by a spreadsheet.
  const safe = typeof v === "string" && /^[=+\-@\t]/.test(s) ? `'${s}` : s;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const money = (n: number) => n.toFixed(2).replace(".", ",");
const french = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export type EntriesFile = { text: string; entries: number; debit: number; credit: number };

/** All the entries of a year, numbered in order. */
export function entriesFile(
  entries: BookEntry[],
  names: Map<string, string>,
  closings: Map<string, string>,
): EntriesFile {
  let debit = 0;
  let credit = 0;
  const rows = entries.flatMap((e, i) =>
    e.lines.map((l) => {
      debit += l.debit;
      credit += l.credit;
      const closed = closings.get(e.date.slice(0, 7));
      return [
        i + 1,
        journalOf(e),
        french(e.date),
        e.reference ?? "",
        l.account_code,
        names.get(l.account_code) ?? "",
        l.label || e.description,
        money(l.debit),
        money(l.credit),
        closed ? french(closed) : "",
      ];
    }),
  );
  return {
    // The mark at the start tells a spreadsheet that the accents are UTF-8.
    text: `\ufeff${[ENTRY_HEAD, ...rows].map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`,
    entries: entries.length,
    debit: Math.round(debit * 100) / 100,
    credit: Math.round(credit * 100) / 100,
  };
}

/** SHA-256 of a text, in hexadecimal: the same file always gives the same one. */
export async function fingerprint(text: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The publisher of the software, as written in its commitment. */
export type Publisher = {
  name: string;
  identity: string;
  address: string;
  contact: string;
  signedOn: string;
  /** Path of the signed paper in the `platform` bucket. */
  file: string;
};

/** What the software does about each of the four conditions of the law, and its limits. */
export const CONDITIONS: { fr: string; ar: string; how: string }[] = [
  {
    fr: "Inaltérabilité",
    ar: "عدم قابلية التغيير",
    how: "الشهر المقفل لا يُضاف إليه ولا يُعدّل ولا يُحذف منه شيء. وكل تغيير قبل الإقفال يُسجَّل بتاريخه وصاحبه والقيمة قبله وبعده.",
  },
  {
    fr: "Sécurisation",
    ar: "التأمين",
    how: "لكل شخص حسابه وكلمة سره، ولا يرى الملف إلا صاحبه ومن أذن له. ولكل شهر مقفل بصمة تكشف أي تغيير.",
  },
  {
    fr: "Conservation",
    ar: "الحفظ",
    how: "تبقى القيود محفوظة ما دام الحساب مفتوحاً. القانون يطلب حفظ الدفاتر ووثائقها 10 سنوات: احتفظ بنسختك أيضاً.",
  },
  {
    fr: "Archivage",
    ar: "الأرشفة",
    how: "ملف القيود السنوي يُحمَّل متى شئت، ويُقرأ بأي برنامج جداول دون الرجوع إلى المنصة.",
  },
];
