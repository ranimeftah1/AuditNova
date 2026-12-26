import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarPlus, Check, EyeOff, MoreHorizontal, RotateCcw } from "lucide-react";
import { DeadlineRow, titleOf } from "@/components/deadlines/DeadlineRow";
import { todayIso } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { getDeadlines, markDeadline } from "@/lib/deadlines.functions";
import { fmtMonth, joinFacts } from "@/lib/format-time";
import {
  agendaOf,
  FORM_NAMES,
  hideKey,
  REGIME_NAMES,
  RULE_NAMES,
  ruleOf,
  type AgendaItem,
  type CompanyCalendar,
} from "@/lib/tax/deadlines";
import { calendarFile } from "@/lib/tax/ics";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

export const DGI_SITE = "https://www.mfdgi.gov.dz";

export function useMarkDeadline() {
  const qc = useQueryClient();
  const markFn = useTypedServerFn(markDeadline);
  return useMutation({
    mutationFn: (v: { key: string; on: boolean; ownerId?: string }) => markFn(v),
    onSuccess: () => {
      for (const key of ["deadlines", "dashboard-stats", "sme-overview"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
}

/** The dates of one company: missed, near, then month by month. */
export function CompanyAgenda() {
  const ownerArg = useOwnerArg();
  const readFn = useTypedServerFn(getDeadlines);
  const { data, error } = useQuery({
    queryKey: ["deadlines", ownerArg.ownerId ?? "me"],
    queryFn: () => readFn(ownerArg),
  });
  const mark = useMarkDeadline();
  const [ahead, setAhead] = useState(90);
  const today = todayIso();

  if (error) {
    return (
      <p role="alert" className="text-destructive">
        {tr((error as Error).message)}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-96 w-full rounded-xl" />;
  const card = data.calendars[0];
  if (!card?.profile.regime) {
    return (
      <div className="space-y-4 rounded-xl border border-dashed p-8 text-center">
        <p>
          {tr(
            "آجالك تُحسب من شكلك القانوني ونظامك الجبائي وعدد عمالك. اكتبها مرة واحدة في البطاقة.",
          )}
        </p>
        {ownerArg.ownerId ? (
          <p className="text-muted-foreground">{tr("اطلب من زبونك أن يكمل بطاقة مؤسسته.")}</p>
        ) : (
          <Button asChild>
            <Link to="/dashboard/company">{tr("أكمل بطاقة المؤسسة")}</Link>
          </Button>
        )}
      </div>
    );
  }

  const { items, hidden } = agendaOf(card, today, ahead);
  const open = items.filter((d) => d.state !== "done");
  const done = items.filter((d) => d.state === "done");
  const late = open.filter((d) => d.state === "late");
  const soon = open.filter((d) => d.state === "soon");
  const months = new Map<string, AgendaItem[]>();
  for (const d of open.filter((x) => x.state === "later")) {
    const m = d.due.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), d]);
  }
  const { form, regime, workers } = card.profile;

  const row = (d: AgendaItem) => (
    <DeadlineRow key={d.key} item={d} today={today}>
      {d.to && d.state !== "done" && (
        <Button size="sm" variant="ghost" asChild>
          <Link to={d.to}>{tr("افتح")}</Link>
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={mark.isPending}
        aria-label={
          d.state === "done"
            ? tr("ألغِ علامة: {{v0}}", { v0: titleOf(d) })
            : tr("تم: {{v0}}", { v0: titleOf(d) })
        }
        onClick={() => mark.mutate({ key: d.key, on: d.state !== "done", ...ownerArg })}
      >
        {d.state === "done" ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
        {d.state === "done" ? tr("ألغِ العلامة") : tr("تم")}
      </Button>
      {d.state !== "done" && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label={tr("المزيد عن {{v0}}", { v0: titleOf(d) })}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => mark.mutate({ key: hideKey(ruleOf(d.key)), on: true, ...ownerArg })}
            >
              <EyeOff aria-hidden /> {tr("لا يعني مؤسستي، أخفِه دائماً")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </DeadlineRow>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <strong>
            <bdi>{card.name}</bdi>
          </strong>
          {": "}
          {joinFacts([
            form && tr(FORM_NAMES[form]),
            regime && tr(REGIME_NAMES[regime]),
            workers ? tr("العمال: {{v0}}", { v0: workers }) : tr("دون عمال"),
          ])}
          .{" "}
          {!ownerArg.ownerId && (
            <Link to="/dashboard/company" className="font-medium text-primary hover:underline">
              {tr("عدّل البطاقة")}
            </Link>
          )}
        </p>
        <Button variant="outline" onClick={() => saveCalendar(card, today)}>
          <CalendarPlus aria-hidden /> {tr("أضف آجال السنة إلى تقويم هاتفي")}
        </Button>
      </div>

      {late.length > 0 && <Group title={tr("متأخرة")}>{late.map(row)}</Group>}
      {soon.length > 0 && <Group title={tr("خلال 10 أيام")}>{soon.map(row)}</Group>}
      {!late.length && !soon.length && (
        <p className="rounded-xl bg-success/10 p-4 font-medium">
          {tr("لا شيء متأخر، ولا أجل خلال 10 أيام.")}
        </p>
      )}
      {[...months].map(([m, list]) => (
        <Group key={m} title={fmtMonth(Number(m.slice(0, 4)), Number(m.slice(5)))}>
          {list.map(row)}
        </Group>
      ))}
      {ahead < 365 && (
        <Button variant="outline" onClick={() => setAhead(365)}>
          {tr("اعرض السنة كلها")}
        </Button>
      )}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer font-medium">
            {tr("ما أنجزته ({{v0}})", { v0: done.length })}
          </summary>
          <ul className="mt-2">{done.map(row)}</ul>
        </details>
      )}
      {hidden.length > 0 && (
        <p className="flex flex-wrap items-center gap-2">
          {tr("آجال أخفيتها:")}
          {hidden.map((rule) => (
            <Button
              key={rule}
              size="sm"
              variant="outline"
              disabled={mark.isPending}
              onClick={() => mark.mutate({ key: hideKey(rule), on: false, ...ownerArg })}
            >
              <RotateCcw aria-hidden /> {tr(RULE_NAMES[rule])}
            </Button>
          ))}
        </p>
      )}
      <OfficialDates />
    </div>
  );
}

export function OfficialDates() {
  return (
    <p className="text-sm text-muted-foreground">
      {tr(
        "هذه هي الآجال العادية في القانون. تمدّدها المديرية العامة للضرائب أحياناً، فراقب إعلاناتها:",
      )}{" "}
      <a
        href={DGI_SITE}
        target="_blank"
        rel="noreferrer"
        className="font-medium text-primary hover:underline"
      >
        <bdi dir="ltr">mfdgi.gov.dz</bdi>
      </a>
    </p>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold">{title}</h2>
      <ul className="mt-1">{children}</ul>
    </section>
  );
}

/** A year of dates for the phone's own calendar, which then does the reminding. */
function saveCalendar(card: CompanyCalendar, today: string) {
  const { items } = agendaOf(card, today, 365);
  const file = calendarFile(
    `AuditNova – ${card.name}`,
    items
      .filter((d) => d.state === "soon" || d.state === "later")
      .map((d) => ({
        uid: `${d.key}-${card.ownerId}@auditnova`,
        day: d.due,
        title: titleOf(d),
        note: `${tr("المرجع:")} ${tr(d.ref)}`,
      })),
  );
  const url = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `AuditNova_${today.slice(0, 4)}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  toast.success(tr("افتح الملف المحفوظ، ويضيف هاتفك الآجال مع تذكير قبل 3 أيام وقبل يوم."));
}
