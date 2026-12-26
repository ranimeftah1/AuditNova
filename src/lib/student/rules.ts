import { roundDzd } from "@/lib/tax/calculations";

/** Straight-line depreciation, the first year counted from the month of entry into service. */
export function calcAnnualDepreciation(cost: number, years: number, startMonth: number) {
  const full = roundDzd(cost / years);
  const months = 13 - startMonth;
  const first = roundDzd((full * months) / 12);
  return { full, months, first, bookAfterTwo: roundDzd(cost - first - full) };
}
