import type { ReactNode } from "react";
import { fmtMonth } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { daysBetween } from "@/lib/tax/invoicing";
import { isRestDay, type AgendaItem } from "@/lib/tax/deadlines";
import { dateLocale, tr } from "@/lib/tr";

/** The title in the reader's language, with "ديسمبر 2026" for "2026-12". */
export const titleOf = (d: { title: string; vars?: Record<string, string> }) =>
  tr(
    d.title,
    Object.fromEntries(
      Object.entries(d.vars ?? {}).map(([k, v]) => {
        const [, y, m] = v.match(/^(\d{4})-(\d{2})$/) ?? [];
        return [k, m ? fmtMonth(Number(y), Number(m)) : v];
      }),
    ),
  );

const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString(dateLocale(), { ...options, timeZone: "UTC" });

/** "بقي 5 أيام"، "تأخر 3 أيام"... in the words of the current language. */
export function distance(d: AgendaItem, today: string): string {
  if (d.state === "done") return tr("تم يوم {{v0}}", { v0: d.doneOn });
  const n = daysBetween(today, d.due);
  if (n === 0) return tr("اليوم");
  if (n === 1) return tr("غداً");
  if (n < 0) return tr("متأخر منذ {{v0}} يوماً", { v0: -n });
  return tr("بعد {{v0}} يوماً", { v0: n });
}

/** One date: the day large, what is due, and what can be done about it. */
export function DeadlineRow({
  item: d,
  today,
  company,
  children,
}: {
  item: AgendaItem;
  today: string;
  /** Shown to an accountant, whose list mixes several companies. */
  company?: string;
  children?: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-4 gap-y-2 border-t py-4 first:border-t-0 sm:grid-cols-[3.25rem_minmax(0,1fr)_auto] sm:items-center">
      <time
        dateTime={d.due}
        className={cn(
          "text-center leading-tight",
          d.state === "late" && "text-destructive",
          d.state === "done" && "text-muted-foreground",
        )}
      >
        <span className="block text-2xl font-bold tabular-nums">{Number(d.due.slice(8))}</span>
        <span className="block text-sm">{day(d.due, { month: "short" })}</span>
      </time>
      <div>
        <p className={cn("font-semibold", d.state === "done" && "text-muted-foreground")}>
          {titleOf(d)}
        </p>
        <p className="text-sm text-muted-foreground">
          {company && (
            <>
              <bdi className="font-medium text-foreground">{company}</bdi>
              {" — "}
            </>
          )}
          <span
            className={cn(
              d.state === "late" && "font-medium text-destructive",
              d.state === "soon" && "font-medium text-foreground",
            )}
          >
            {distance(d, today)}
          </span>
          {(d.state === "soon" || d.state === "later") && isRestDay(d.due) && (
            <> — {tr("{{v0}} يوم راحة، فقدّمه قبله", { v0: day(d.due, { weekday: "long" }) })}</>
          )}
        </p>
      </div>
      {children && (
        <div className="col-start-2 flex flex-wrap items-center gap-1 sm:col-start-3">
          {children}
        </div>
      )}
    </li>
  );
}
