import { roundDzd } from "@/lib/tax/calculations";

/** Statements read from the trial balance, by the classes of the Algerian SCF. */
export type AccountTotal = { account_code: string; debit: number; credit: number };

const sum = (rows: AccountTotal[], prefixes: string[], side: "debit" | "credit") =>
  roundDzd(
    rows
      .filter((r) => prefixes.some((p) => r.account_code.startsWith(p)))
      .reduce((s, r) => s + (side === "debit" ? r.debit - r.credit : r.credit - r.debit), 0),
  );

export type StatementLine = {
  key: string;
  label: string;
  fr: string;
  amount: number;
  /** A total is worked out from the lines above it. */
  total?: boolean;
};

/** Income statement by nature (compte de résultat par nature, arrêté du 26 juillet 2008). */
export function incomeStatement(rows: AccountTotal[]) {
  const products = (...p: string[]) => sum(rows, p, "credit");
  const charges = (...p: string[]) => sum(rows, p, "debit");
  const production = products("70", "72", "73", "74");
  const consumption = charges("60", "61", "62");
  const added = roundDzd(production - consumption);
  const staff = charges("63");
  const taxes = charges("64");
  const ebe = roundDzd(added - staff - taxes);
  const otherIn = products("75", "78");
  const otherOut = charges("65", "68");
  const operating = roundDzd(ebe + otherIn - otherOut);
  const financial = roundDzd(products("76") - charges("66"));
  const beforeTax = roundDzd(operating + financial);
  const incomeTax = charges("69");
  const unusual = roundDzd(products("77") - charges("67"));
  const net = roundDzd(beforeTax - incomeTax + unusual);
  const lines: StatementLine[] = [
    {
      key: "production",
      label: "إنتاج الفترة",
      fr: "Production de l'exercice",
      amount: production,
    },
    {
      key: "consumption",
      label: "استهلاك الفترة",
      fr: "Consommation de l'exercice",
      amount: -consumption,
    },
    { key: "added", label: "القيمة المضافة", fr: "Valeur ajoutée", amount: added, total: true },
    { key: "staff", label: "أعباء المستخدمين", fr: "Charges de personnel", amount: -staff },
    { key: "taxes", label: "الضرائب والرسوم", fr: "Impôts, taxes et versements", amount: -taxes },
    {
      key: "ebe",
      label: "إجمالي فائض الاستغلال",
      fr: "Excédent brut d'exploitation",
      amount: ebe,
      total: true,
    },
    {
      key: "otherIn",
      label: "منتجات عملياتية أخرى واسترجاعات",
      fr: "Autres produits opérationnels et reprises",
      amount: otherIn,
    },
    {
      key: "otherOut",
      label: "أعباء عملياتية أخرى واهتلاكات",
      fr: "Autres charges opérationnelles et dotations",
      amount: -otherOut,
    },
    {
      key: "operating",
      label: "النتيجة العملياتية",
      fr: "Résultat opérationnel",
      amount: operating,
      total: true,
    },
    { key: "financial", label: "النتيجة المالية", fr: "Résultat financier", amount: financial },
    {
      key: "beforeTax",
      label: "النتيجة العادية قبل الضرائب",
      fr: "Résultat ordinaire avant impôts",
      amount: beforeTax,
      total: true,
    },
    {
      key: "incomeTax",
      label: "الضرائب على النتيجة",
      fr: "Impôts sur les résultats",
      amount: -incomeTax,
    },
    {
      key: "unusual",
      label: "النتيجة غير العادية",
      fr: "Résultat extraordinaire",
      amount: unusual,
    },
    { key: "net", label: "صافي نتيجة الفترة", fr: "Résultat net", amount: net, total: true },
  ];
  return {
    lines,
    net,
    /** Purchases booked but not yet passed through the stock: their cost is not in the result. */
    pendingPurchases: sum(rows, ["38"], "debit"),
  };
}

/** A short balance sheet: what the company has, and where it comes from. */
export function balanceSheet(rows: AccountTotal[]) {
  const debit = (...p: string[]) => sum(rows, p, "debit");
  // A third-party or bank account is an asset or a debt depending on its balance.
  const sided = (cls: string) => {
    let owed = 0;
    let owing = 0;
    for (const r of rows) {
      if (!r.account_code.startsWith(cls)) continue;
      const b = r.debit - r.credit;
      if (b > 0) owed += b;
      else owing -= b;
    }
    return { owed: roundDzd(owed), owing: roundDzd(owing) };
  };
  const third = sided("4");
  const cash = sided("5");
  const { net } = incomeStatement(rows);
  const assets: StatementLine[] = [
    { key: "fixed", label: "التثبيتات", fr: "Immobilisations", amount: debit("2") },
    { key: "stock", label: "المخزونات", fr: "Stocks", amount: debit("3") },
    { key: "receivable", label: "الحسابات الدائنة للغير", fr: "Créances", amount: third.owed },
    { key: "cash", label: "الخزينة", fr: "Trésorerie", amount: cash.owed },
  ];
  const sources: StatementLine[] = [
    { key: "equity", label: "رؤوس الأموال", fr: "Capitaux", amount: sum(rows, ["1"], "credit") },
    { key: "net", label: "نتيجة الفترة", fr: "Résultat", amount: net },
    { key: "payable", label: "ديون الغير", fr: "Dettes de tiers", amount: third.owing },
    { key: "overdraft", label: "خزينة الخصوم", fr: "Trésorerie passif", amount: cash.owing },
  ];
  const total = (l: StatementLine[]) => roundDzd(l.reduce((s, x) => s + x.amount, 0));
  return { assets, sources, totalAssets: total(assets), totalSources: total(sources) };
}

/**
 * The stock counted on the last day of a month. What was bought goes into the
 * stock, and what is no longer there was sold or used: it becomes the cost of the
 * month (SCF, inventaire intermittent).
 */
export function stockEntry(
  rows: AccountTotal[],
  counted: { goods: number; materials: number },
): { account_code: string; label: string; debit: number; credit: number }[] {
  const lines: { account_code: string; label: string; debit: number; credit: number }[] = [];
  const add = (account_code: string, label: string, amount: number) => {
    const a = roundDzd(amount);
    if (a !== 0)
      lines.push({ account_code, label, debit: Math.max(0, a), credit: Math.max(0, -a) });
  };
  for (const [stock, purchases, cost, what, left] of [
    ["30", "380", "600", "marchandises", counted.goods],
    ["31", "381", "601", "matières premières", counted.materials],
  ] as const) {
    const opening = sum(rows, [stock], "debit");
    const bought = sum(rows, [purchases], "debit");
    const used = roundDzd(opening + bought - left);
    if (used < 0) throw new StockTooHigh();
    add(stock, `Entrée en stock — ${what}`, bought);
    add(purchases, `Entrée en stock — ${what}`, -bought);
    add(cost, `Consommation — ${what}`, used);
    add(stock, `Sortie de stock — ${what}`, -used);
  }
  return lines;
}

export class StockTooHigh extends Error {
  constructor() {
    super("قيمة المخزون أكبر مما اشتريته وما كان عندك. راجع قيمة الجرد أو فواتير الشراء.");
  }
}
