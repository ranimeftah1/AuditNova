import { roundDzd } from "@/lib/tax/calculations";
import type { BuiltEntry, EntryLine } from "@/lib/tax/journal";

/**
 * What the company bought to last, and the part of its cost that each year carries:
 * the same amount every day from the day it is used, until the whole cost is counted.
 */

/** Accounts of the register, with a usual life. The real life is the member's to say. */
export const ASSET_ACCOUNTS = {
  "215": { name: "آلات ومعدات", years: 10 },
  "218": { name: "سيارة، حاسوب، أثاث", years: 5 },
  "213": { name: "مبانٍ ومحلات", years: 20 },
  "204": { name: "برمجيات", years: 5 },
  "205": { name: "براءات ورخص وعلامات", years: 5 },
  "211": { name: "أراضٍ (لا تُهتلك)", years: null },
} as const;
export type AssetAccount = keyof typeof ASSET_ACCOUNTS;

export type Asset = {
  account: string;
  in_service: string;
  cost_dzd: number;
  years: number | null;
  out_on: string | null;
};

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** The day after the last one of an asset's life. */
function endOf(a: Asset): number {
  const d = new Date(at(a.in_service));
  d.setUTCMonth(d.getUTCMonth() + Math.round((a.years ?? 0) * 12));
  return d.getTime();
}

/** Depreciation counted up to the evening of a day. */
function countedOn(a: Asset, day: string): number {
  if (!a.years) return 0;
  const start = at(a.in_service);
  const end = endOf(a);
  const until = Math.min(at(day) + DAY, end, a.out_on ? at(a.out_on) + DAY : end);
  if (until <= start) return 0;
  return until >= end
    ? roundDzd(a.cost_dzd)
    : roundDzd((a.cost_dzd * (until - start)) / (end - start));
}

export type AssetYear = { charge: number; counted: number; net: number };

/** One asset in one year: the part of the year, all the parts so far, and what is left. */
export function assetYear(a: Asset, year: number): AssetYear {
  const counted = countedOn(a, `${year}-12-31`);
  const charge = roundDzd(counted - countedOn(a, `${year - 1}-12-31`));
  return { charge, counted, net: roundDzd(a.cost_dzd - counted) };
}

/** Was it in the company at some time of this year? */
export const inYear = (a: Asset, year: number) =>
  a.in_service <= `${year}-12-31` && (!a.out_on || a.out_on >= `${year}-01-01`);

/** 2815 for 215, 2804 for 204... */
export const wearAccount = (account: string) => `28${account.slice(1)}`;

/** The entry of the year (681 against 28x), dated 31 December. Null when there is nothing. */
export function depreciationEntry(assets: Asset[], year: number): BuiltEntry | null {
  const by = new Map<string, number>();
  for (const a of assets) {
    const { charge } = assetYear(a, year);
    if (charge > 0) {
      const code = wearAccount(a.account);
      by.set(code, roundDzd((by.get(code) ?? 0) + charge));
    }
  }
  const total = roundDzd([...by.values()].reduce((s, n) => s + n, 0));
  if (!total) return null;
  const lines: EntryLine[] = [
    { account_code: "681", label: `Dotation ${year}`, debit: total, credit: 0 },
    ...[...by]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([account_code, credit]) => ({
        account_code,
        label: `Amortissement ${year}`,
        debit: 0,
        credit,
      })),
  ];
  return {
    entry_date: `${year}-12-31`,
    reference: `AMORT-${year}`,
    description: `Dotation aux amortissements ${year}`,
    lines,
  };
}
