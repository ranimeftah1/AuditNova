import { roundDzd } from "@/lib/tax/calculations";

/**
 * IFU, the single flat-rate tax (CIDTA art. 282 bis and following), rules of 2026:
 * 5% on production and sale of goods, 12% on other activities (art. 282 sexies),
 * 0.5% for auto-entrepreneurs (LF 2024 art. 18). Minimum 30 000 DA, or 10 000 DA
 * for an auto-entrepreneur, paid in one go (art. 365 bis). Otherwise 50% with the
 * G12 before 30 June, 25% from 1 to 15 September, 25% from 1 to 15 December (art. 365).
 */
export const IFU_RULES = {
  goods: { rate: 0.05, minimum: 30_000, ceiling: 8_000_000 },
  services: { rate: 0.12, minimum: 30_000, ceiling: 8_000_000 },
  auto: { rate: 0.005, minimum: 10_000, ceiling: 5_000_000 },
} as const;
export type IfuActivity = keyof typeof IFU_RULES;

export type IfuTurnover = { goods: number; services: number };
export type Instalment = { key: "june" | "september" | "december"; amount: number };

const instalmentsOf = (due: number, atMinimum: boolean): Instalment[] => {
  if (atMinimum) return [{ key: "june", amount: due }];
  const half = roundDzd(due * 0.5);
  const quarter = roundDzd(due * 0.25);
  return [
    { key: "june", amount: half },
    { key: "september", amount: quarter },
    // The last one takes the rounding, so the three add up to the tax.
    { key: "december", amount: roundDzd(due - half - quarter) },
  ];
};

/** The tax of a year for both kinds of activity together. */
export function ifuOf(turnover: IfuTurnover, auto = false) {
  const goods = Math.max(0, turnover.goods);
  const services = Math.max(0, turnover.services);
  const { minimum, ceiling } = auto ? IFU_RULES.auto : IFU_RULES.goods;
  const rates = auto
    ? { goods: IFU_RULES.auto.rate, services: IFU_RULES.auto.rate }
    : { goods: IFU_RULES.goods.rate, services: IFU_RULES.services.rate };
  const computed = roundDzd(goods * rates.goods + services * rates.services);
  const atMinimum = computed <= minimum;
  const due = atMinimum ? minimum : computed;
  return {
    total: roundDzd(goods + services),
    rates,
    minimum,
    ceiling,
    computed,
    due,
    atMinimum,
    overCeiling: goods + services > ceiling,
    instalments: instalmentsOf(due, atMinimum),
  };
}

/**
 * The G12 bis, filed before 20 January: the turnover really made is compared with
 * the one declared in June, and the tax on the difference is paid with it.
 */
export function ifuAdjustment(expected: IfuTurnover, made: IfuTurnover, auto = false) {
  const before = ifuOf(expected, auto);
  const after = ifuOf(made, auto);
  return { before, after, extra: roundDzd(Math.max(0, after.due - before.due)) };
}

/** One activity alone, as in the exercises. */
export function calcIfu(turnover: number, activity: IfuActivity) {
  const auto = activity === "auto";
  const r = ifuOf(
    activity === "services" ? { goods: 0, services: turnover } : { goods: turnover, services: 0 },
    auto,
  );
  return { ...r, rate: IFU_RULES[activity].rate };
}
