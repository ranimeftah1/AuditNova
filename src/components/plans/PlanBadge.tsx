import { Link } from "@tanstack/react-router";
import { usePrices } from "@/components/plans/AccountChooser";
import { fmtDate } from "@/lib/format-time";
import { entitlementOf } from "@/lib/plans";
import type { Account } from "@/lib/session";
import { daysLeft } from "@/lib/student/progress";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** Shown only when there is something to know: a trial, a plan about to end, or the free plan. */
export function PlanBadge({ account }: { account: Account | null }) {
  const settings = usePrices();
  if (!settings || !account?.profile?.account_subtype || account.isAdmin) return null;
  const e = entitlementOf(
    { type: account.profile.account_type, subtype: account.profile.account_subtype },
    account.subscription,
    settings,
  );
  const left = e.until ? daysLeft(e.until.slice(0, 10)) : null;
  const ending = e.state === "active" && left !== null && left <= 10;
  if (e.state !== "trial" && e.state !== "free" && !ending) return null;
  return (
    <Link
      to="/dashboard/subscription"
      className={cn(
        "hidden rounded-full px-3 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline",
        ending || (left !== null && left <= 3)
          ? "bg-warning/20"
          : "bg-primary/10 text-primary hover:bg-primary/20",
      )}
    >
      {e.state === "free"
        ? tr("الباقة المجانية")
        : e.state === "trial"
          ? tr("تجربة إلى غاية {{v0}}", { v0: fmtDate(e.until!) })
          : tr("ينتهي اشتراكك في {{v0}}", { v0: fmtDate(e.until!) })}
    </Link>
  );
}
