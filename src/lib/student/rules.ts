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

export function calcIfu(turnover: number, activity: IfuActivity) {
  const { rate, minimum, ceiling } = IFU_RULES[activity];
  const computed = roundDzd(Math.max(0, turnover) * rate);
  const atMinimum = computed <= minimum;
  const due = atMinimum ? minimum : computed;
  const half = roundDzd(due * 0.5);
  const quarter = roundDzd(due * 0.25);
  return {
    rate,
    minimum,
    ceiling,
    computed,
    due,
    atMinimum,
    overCeiling: turnover > ceiling,
    instalments: atMinimum
      ? [{ key: "june", amount: due }]
      : [
          { key: "june", amount: half },
          { key: "september", amount: quarter },
          // The last one takes the rounding, so the three add up to the tax.
          { key: "december", amount: roundDzd(due - half - quarter) },
        ],
  };
}

/** Straight-line depreciation, the first year counted from the month of entry into service. */
export function calcAnnualDepreciation(cost: number, years: number, startMonth: number) {
  const full = roundDzd(cost / years);
  const months = 13 - startMonth;
  const first = roundDzd((full * months) / 12);
  return { full, months, first, bookAfterTwo: roundDzd(cost - first - full) };
}
