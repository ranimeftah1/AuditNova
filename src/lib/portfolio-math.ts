import type { PortfolioInvestment } from "@/lib/portfolio.functions";
import { tr } from "@/lib/tr";

type Stake = Pick<
  PortfolioInvestment,
  "status" | "amount_dzd" | "equity_pct" | "current_valuation_dzd" | "exit_amount_dzd"
>;

/** What the stake is worth today, in DZD: the exit amount, zero, or equity × current valuation. */
export function currentValue(i: Stake) {
  if (i.status === "written_off") return 0;
  if (i.status === "exited") return Number(i.exit_amount_dzd ?? 0);
  if (i.equity_pct && i.current_valuation_dzd != null) {
    return (Number(i.current_valuation_dzd) * Number(i.equity_pct)) / 100;
  }
  return Number(i.amount_dzd);
}

/** Days since the last follow-up (or since the investment when there is none). */
export function daysSinceFollowUp(i: Pick<PortfolioInvestment, "invested_on" | "updates">) {
  const last = i.updates.at(-1)?.period_end ?? i.invested_on;
  return Math.floor((Date.now() - new Date(last).getTime()) / 86_400_000);
}

export function formatDzd(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  return tr("{{v0}} دج", { v0: Math.round(n).toLocaleString("fr-DZ") });
}
