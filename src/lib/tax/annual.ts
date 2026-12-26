import { ADVANCE_RATE, irgFromBareme, roundDzd } from "@/lib/tax/calculations";
import { IBS_RATES, type IbsRegime } from "@/lib/tax/constants";

/** Paid even in a year of loss (CIDTA art. 356). */
export const IBS_MINIMUM = 10_000;

export type YearInput = {
  /** Result of the books before tax. */
  result: number;
  /** Charges the tax rules refuse, put back. */
  added: number;
  /** Income already taxed or exempt, taken out. */
  deducted: number;
  /** Losses of the four years before (CIDTA art. 147). */
  losses: number;
};

/** From the result of the books to the one that is taxed. */
export function taxableResult({ result, added, deducted, losses }: YearInput) {
  const before = roundDzd(result + added - deducted);
  const lossesUsed = before > 0 ? roundDzd(Math.min(before, Math.max(0, losses))) : 0;
  return {
    before,
    lossesUsed,
    taxable: roundDzd(Math.max(0, before - lossesUsed)),
    /** What a loss of this year adds to the ones still to use. */
    toCarry: roundDzd(Math.max(0, losses) - lossesUsed + Math.max(0, -before)),
  };
}

/** The tax of the year, what is left of it after the advances, and next year's advances. */
export function yearTax({
  taxable,
  person,
  regime,
  advances,
}: {
  taxable: number;
  /** A natural person: IRG, by brackets, as if there was no other income. */
  person: boolean;
  regime: IbsRegime;
  advances: number;
}) {
  const computed = roundDzd(
    person ? irgFromBareme(taxable / 12) * 12 : taxable * IBS_RATES[regime],
  );
  const tax = person ? computed : Math.max(computed, IBS_MINIMUM);
  return {
    computed,
    tax,
    atMinimum: !person && computed < IBS_MINIMUM,
    /** Positive: to pay. Negative: paid too much. */
    balance: roundDzd(tax - Math.max(0, advances)),
    nextAdvance: roundDzd(tax * ADVANCE_RATE),
  };
}
