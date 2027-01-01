import { CASH_LIMIT, roundDzd } from "@/lib/tax/calculations";
import type { TvaRateKey } from "@/lib/tax/constants";

/**
 * A second look at a monthly return before it is filed: written rules over the
 * invoices and payslips of the period, no model and no guess. Each finding names the
 * papers concerned and, when there is one, the article it rests on.
 */

export type ReviewInvoice = {
  number: string;
  type: "sale" | "purchase";
  date: string;
  party: string;
  nif: string | null;
  rc: string | null;
  address: string | null;
  method: string | null;
  ht: number;
  tva: number;
  ttc: number;
  /** Part of it sold or bought at 0%. */
  exempt: number;
  /** Its TVA already counts as a cost. */
  vatLost: boolean;
};
export type ReviewFacts = {
  vat: boolean;
  card: { nif: boolean; workers: number };
  invoices: ReviewInvoice[];
  /** Purchases of the year before the period, to see a paper entered twice. */
  earlier: { number: string; party: string }[];
  /** Numbers of the sales of this year, up to the end of the period. */
  saleNumbers: string[];
  slips: number;
  /** TVA collected in the three periods before. */
  before: number[];
  previous: { saved: boolean; invoices: number };
  /** Purchases entered after the return of their month was saved: their TVA was left out. */
  omitted: {
    id: string;
    number: string;
    party: string;
    bases: { rateKey: TvaRateKey; ht: number }[];
  }[];
  due: string;
  today: string;
};
/** What the return on the screen says. */
export type ReviewReturn = {
  collected: number;
  creditCarried: number;
  creditExpected: number;
  advance: { number: number; yearTax: number };
};

export type Finding = {
  id: string;
  /** "fix": wrong as it is. "check": right only if the member knows why. */
  level: "fix" | "check";
  text: string;
  vars?: Record<string, string | number>;
  /** The papers it is about. */
  papers?: string[];
};

const key = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\p{L}\p{N}]+/gu, "");
const paper = (i: { number: string; party: string }) => `${i.number}, ${i.party}`;

/** Numbers missing between the first and the last of each series ("2026-", "F"...). */
export function seriesGaps(numbers: string[]): string[] {
  const series = new Map<string, Map<number, number>>();
  for (const raw of numbers) {
    const m = raw.trim().match(/^(.*?)(\d{1,9})$/);
    if (!m) continue;
    const seen = series.get(m[1]) ?? new Map<number, number>();
    seen.set(Number(m[2]), m[2].length);
    series.set(m[1], seen);
  }
  const out: string[] = [];
  for (const [prefix, seen] of series) {
    const found = [...seen.keys()].sort((a, b) => a - b);
    for (let i = 1; i < found.length; i++) {
      // A jump of hundreds is another way of numbering, not missing papers.
      if (found[i] - found[i - 1] > 50) continue;
      for (let n = found[i - 1] + 1; n < found[i]; n++) {
        out.push(prefix + String(n).padStart(seen.get(found[i - 1]) ?? 1, "0"));
      }
    }
  }
  return out;
}

function twice(f: ReviewFacts): string[] {
  const seen = new Set(f.earlier.map((e) => `${key(e.number)}|${key(e.party)}`));
  const out: string[] = [];
  for (const i of f.invoices.filter((x) => x.type === "purchase")) {
    const k = `${key(i.number)}|${key(i.party)}`;
    if (key(i.number) && seen.has(k)) out.push(paper(i));
    seen.add(k);
  }
  return out;
}

export function reviewG50(f: ReviewFacts, r: ReviewReturn): Finding[] {
  const out: Finding[] = [];
  const add = (
    level: Finding["level"],
    id: string,
    text: string,
    papers?: string[],
    vars?: Finding["vars"],
  ) => out.push({ id, level, text, papers, vars });
  const bought = f.invoices.filter((i) => i.type === "purchase" && i.tva > 0 && !i.vatLost);
  const sold = f.invoices.filter((i) => i.type === "sale");

  if (!f.card.nif) {
    add("fix", "card", "بطاقة مؤسستك بلا رقم تعريف جبائي (NIF). التصريح لا يُقبل بدونه.");
  }
  if (f.vat) {
    const unknown = bought.filter((i) => !i.nif?.trim() || !i.rc?.trim() || !i.address?.trim());
    if (unknown.length) {
      add(
        "fix",
        "supplier",
        "فواتير شراء ينقصها NIF المورّد أو سجله التجاري أو عنوانه. خصم TVA يتطلب هذه المعلومات (المادة 29 من قانون الرسوم على رقم الأعمال).",
        unknown.map((i) => {
          const missing = [
            !i.nif?.trim() && "NIF",
            !i.rc?.trim() && "RC",
            !i.address?.trim() && "adresse",
          ].filter(Boolean);
          return `${paper(i)}: ${missing.join(", ")}`;
        }),
      );
    }
    const cash = bought.filter((i) => i.method === "cash" && i.ttc > CASH_LIMIT);
    if (cash.length) {
      add(
        "fix",
        "cash",
        "فواتير شراء فوق 1 000 000 دج مدفوعة نقداً: TVA عليها لا تُخصم، إلا إذا دُفع المبلغ في حساب المورّد البنكي أو البريدي (المادة 30).",
        cash.map(paper),
      );
    }
  }
  const copies = twice(f);
  if (copies.length) {
    add("fix", "twice", "فاتورة شراء مسجلة مرتين: نفس الرقم ونفس المورّد. احذف الزائدة.", copies);
  }
  if (r.advance.number > 0 && !r.advance.yearTax) {
    add(
      "check",
      "advance",
      "في هذا التصريح تسبيق على ضريبة الأرباح، وضريبة السنة المرجعية فارغة. اكتبها في خانة التسبيقات، إلا إذا كنت معفى.",
    );
  }
  const omitted = roundDzd(
    f.omitted.reduce((s, o) => s + o.bases.reduce((t, b) => t + b.ht, 0), 0),
  );
  if (f.vat && omitted > 0) {
    add(
      "check",
      "omitted",
      "فواتير شراء من أشهر سابقة سُجلت بعد تصريح شهرها. TVA عليها لم تُخصم بعد، وتستطيع خصمها الآن في سطر منفصل (المادة 30).",
      f.omitted.map(paper),
    );
  }
  if (Math.abs(r.creditCarried - r.creditExpected) >= 1) {
    add(
      "check",
      "credit",
      "رصيد TVA المرحّل {{v0}} دج، وتصريح الفترة السابقة يقول {{v1}} دج.",
      undefined,
      { v0: r.creditCarried, v1: r.creditExpected },
    );
  }
  if (!f.previous.saved && f.previous.invoices > 0) {
    add(
      "check",
      "previous",
      "تصريح الفترة السابقة غير محفوظ في المنصة، وعدد فواتيرها {{v0}}. إن بقي لها رصيد TVA فاكتبه.",
      undefined,
      { v0: f.previous.invoices },
    );
  }
  const gaps = seriesGaps(f.saleNumbers);
  if (gaps.length) {
    add(
      "check",
      "series",
      "أرقام ناقصة في تسلسل فواتير البيع. إن أُلغيت فاتورة فاحتفظ بأصلها.",
      gaps.slice(0, 20),
    );
  }
  const exempt = f.vat ? sold.filter((i) => i.exempt > 0) : [];
  if (exempt.length) {
    add(
      "check",
      "exempt",
      "مبيعات بنسبة 0%. احتفظ بوثيقة الإعفاء أو بشهادة الشراء دون رسم لكل زبون.",
      exempt.map(paper),
    );
  }
  if (f.card.workers > 0 && f.slips === 0) {
    add(
      "check",
      "payslips",
      "عدد العمال في بطاقتك {{v0}}، ولا يوجد أي كشف أجر لهذه الفترة. IRG الأجور يُصرَّح به هنا.",
      undefined,
      { v0: f.card.workers },
    );
  }
  const known = f.before.filter((n) => n > 0);
  if (f.vat && known.length >= 2) {
    const usual = roundDzd(known.reduce((s, n) => s + n, 0) / known.length);
    if (r.collected < usual / 2 || r.collected > usual * 2) {
      add(
        "check",
        "jump",
        "TVA المحصّلة {{v0}} دج، ومتوسط الفترات السابقة {{v1}} دج. تأكد أن كل فواتير البيع مسجلة.",
        undefined,
        { v0: r.collected, v1: usual },
      );
    }
  }
  return out.sort((a, b) => Number(a.level === "check") - Number(b.level === "check"));
}

/** TVA left out of earlier returns, by rate: one line each, apart from the month's own. */
export function omittedLines(
  f: ReviewFacts,
): { rateKey: TvaRateKey; baseHt: number; invoiceIds: string[] }[] {
  const lines = new Map<TvaRateKey, { baseHt: number; invoiceIds: string[] }>();
  for (const o of f.omitted) {
    for (const b of o.bases) {
      if (b.rateKey === "exempt") continue;
      const line = lines.get(b.rateKey) ?? { baseHt: 0, invoiceIds: [] };
      line.baseHt = roundDzd(line.baseHt + b.ht);
      if (!line.invoiceIds.includes(o.id)) line.invoiceIds.push(o.id);
      lines.set(b.rateKey, line);
    }
  }
  return [...lines].map(([rateKey, l]) => ({ rateKey, ...l }));
}
