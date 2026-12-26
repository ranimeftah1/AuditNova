/**
 * Figures read from the financial periods a company typed. A period can be a
 * month, a quarter or a year: everything is brought to one month first, so two
 * periods of different lengths can be compared.
 */
export type Period = {
  period_start?: string | null;
  period_end: string;
  revenue_dzd?: number | null;
  cogs_dzd?: number | null;
  opex_dzd?: number | null;
  ebitda_dzd?: number | null;
  cash_dzd?: number | null;
  assets_dzd?: number | null;
  liabilities_dzd?: number | null;
  customers_count?: number | null;
};

const n = (v: number | null | undefined) => Number(v) || 0;
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Length of a period in months. Without a first day it is taken as a year, like a fiscal year. */
export function monthsOf(p: Pick<Period, "period_start" | "period_end">): number {
  if (!p.period_start) return 12;
  const days = (Date.parse(p.period_end) - Date.parse(p.period_start)) / 86_400_000 + 1;
  return Number.isFinite(days) ? Math.max(1, Math.round(days / 30.4375)) : 12;
}

export const byDate = <T extends Period>(periods: T[]): T[] =>
  [...periods].sort((a, b) => a.period_end.localeCompare(b.period_end));

/** Revenue and spending of an average month. Spending is purchases and running costs together. */
export function monthly(p: Period) {
  const months = monthsOf(p);
  const revenue = n(p.revenue_dzd) / months;
  const spending = (n(p.cogs_dzd) + n(p.opex_dzd)) / months;
  return { revenue, spending, loss: Math.max(0, spending - revenue) };
}

export type Growth = {
  hasData: boolean;
  revenue: number | null;
  spending: number | null;
  /** What the cash loses each month. 0 when revenue covers the spending. */
  loss: number | null;
  /** Months before the cash runs out at this loss; null when nothing is lost. */
  runwayMonths: number | null;
  /** Months of spending the cash covers if nothing came in. */
  coverMonths: number | null;
  /** Monthly revenue against the period before, in percent. */
  growthRate: number | null;
  revenuePerCustomer: number | null;
};

export function growthOf(periods: Period[]): Growth {
  const sorted = byDate(periods);
  const latest = sorted.at(-1);
  if (!latest) {
    return {
      hasData: false,
      revenue: null,
      spending: null,
      loss: null,
      runwayMonths: null,
      coverMonths: null,
      growthRate: null,
      revenuePerCustomer: null,
    };
  }
  const now = monthly(latest);
  const prev = sorted.at(-2);
  const before = prev ? monthly(prev).revenue : 0;
  const cash = latest.cash_dzd == null ? null : n(latest.cash_dzd);
  const customers = n(latest.customers_count);
  return {
    hasData: true,
    revenue: Math.round(now.revenue),
    spending: Math.round(now.spending),
    loss: Math.round(now.loss),
    runwayMonths: cash !== null && now.loss > 0 ? round1(cash / now.loss) : null,
    coverMonths: cash !== null && now.spending > 0 ? round1(cash / now.spending) : null,
    growthRate: before > 0 ? round1(((now.revenue - before) / before) * 100) : null,
    revenuePerCustomer: customers > 0 ? Math.round(now.revenue / customers) : null,
  };
}

export type MaturityItem = { key: string; score: number | null; value: number | null };
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
const CARD = ["legal_name", "nif", "nis", "rc", "ai", "address"] as const;
export type CompanyCard = Partial<Record<(typeof CARD)[number], string | null>> | null;

/**
 * Five marks out of 100 and their average. A mark that cannot be computed is
 * left out of the average instead of counting as zero.
 */
export function maturityOf(periods: Period[], company: CompanyCard) {
  const latest = byDate(periods).at(-1);
  if (!latest) return { items: [] as MaturityItem[], total: null };
  const g = growthOf(periods);
  const revenue = n(latest.revenue_dzd);
  const assets = n(latest.assets_dzd);
  const margin = revenue > 0 && latest.ebitda_dzd != null ? n(latest.ebitda_dzd) / revenue : null;
  const debt = assets > 0 ? n(latest.liabilities_dzd) / assets : null;
  const filled = CARD.filter((k) => company?.[k]?.toString().trim()).length / CARD.length;
  const items: MaturityItem[] = [
    { key: "margin", score: margin === null ? null : clamp(margin * 400), value: margin },
    {
      key: "cash",
      score: g.coverMonths === null ? null : clamp((g.coverMonths / 6) * 100),
      value: g.coverMonths,
    },
    { key: "debt", score: debt === null ? null : clamp((1 - debt) * 100), value: debt },
    {
      key: "growth",
      score: g.growthRate === null ? null : clamp(50 + g.growthRate * 2.5),
      value: g.growthRate,
    },
    { key: "card", score: clamp(filled * 100), value: filled },
  ];
  const marks = items.flatMap((i) => (i.score === null ? [] : [i.score]));
  return { items, total: Math.round(marks.reduce((a, b) => a + b, 0) / marks.length) };
}
