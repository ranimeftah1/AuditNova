import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { OfficialDates, useMarkDeadline } from "@/components/deadlines/CompanyAgenda";
import { DeadlineRow, titleOf } from "@/components/deadlines/DeadlineRow";
import { todayIso } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { setActingClient } from "@/lib/acting-client";
import { getDeadlines } from "@/lib/deadlines.functions";
import { joinFacts } from "@/lib/format-time";
import { agendaOf, type AgendaItem, type CompanyCalendar } from "@/lib/tax/deadlines";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

type Row = AgendaItem & { client: CompanyCalendar };
const ALL = "all";

/** Every client's dates in one list, the most pressing first. */
export function ClientsAgenda() {
  const navigate = useNavigate();
  const readFn = useTypedServerFn(getDeadlines);
  const { data, error } = useQuery({
    queryKey: ["deadlines", "clients"],
    queryFn: () => readFn({ clients: true }),
  });
  const mark = useMarkDeadline();
  const [client, setClient] = useState(ALL);
  const today = todayIso();

  if (error) {
    return (
      <p role="alert" className="text-destructive">
        {tr((error as Error).message)}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-96 w-full rounded-xl" />;
  const { calendars, withoutCard } = data;
  if (!calendars.length && !withoutCard) {
    return (
      <div className="space-y-4 rounded-xl border border-dashed p-8 text-center">
        <p>{tr("هنا تجتمع آجال كل زبائنك. يظهر الزبون حين يدعوك من حسابه وتقبل الدعوة.")}</p>
        <Button asChild>
          <Link to="/dashboard/clients">{tr("افتح ملفات الزبائن")}</Link>
        </Button>
      </div>
    );
  }
  const silent = calendars.filter((c) => !c.profile.regime);
  const rows: Row[] = calendars
    .filter((c) => client === ALL || c.ownerId === client)
    .flatMap((c) => agendaOf(c, today, 30).items.map((d) => ({ ...d, client: c })))
    .filter((d) => d.state !== "done")
    .sort((a, b) => a.due.localeCompare(b.due) || a.client.name.localeCompare(b.client.name));
  const groups: [string, Row[]][] = [
    [tr("متأخرة"), rows.filter((d) => d.state === "late")],
    [tr("خلال 10 أيام"), rows.filter((d) => d.state === "soon")],
    [tr("خلال 30 يوماً"), rows.filter((d) => d.state === "later")],
  ];
  const openFile = (d: Row) => {
    setActingClient({ id: d.client.ownerId, name: d.client.name });
    void navigate({ to: d.to ?? "/dashboard/deadlines" });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          {tr("{{v0}} ملفات. متأخر: {{v1}}، وخلال 10 أيام: {{v2}}.", {
            v0: calendars.length + withoutCard,
            v1: groups[0][1].length,
            v2: groups[1][1].length,
          })}
        </p>
        <Select value={client} onValueChange={(v) => v && setClient(v)}>
          <SelectTrigger className="w-60" aria-label={tr("الزبون")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{tr("كل الزبائن")}</SelectItem>
            {calendars.map((c) => (
              <SelectItem key={c.ownerId} value={c.ownerId}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {rows.length === 0 && (
        <p className="rounded-xl bg-success/10 p-4 font-medium">
          {tr("لا أجل خلال 30 يوماً في هذه الملفات.")}
        </p>
      )}
      {groups.map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title}>
              <h2 className="text-lg font-bold">{title}</h2>
              <ul className="mt-1">
                {list.map((d) => (
                  <DeadlineRow
                    key={d.client.ownerId + d.key}
                    item={d}
                    today={today}
                    company={d.client.name}
                  >
                    <Button size="sm" variant="ghost" onClick={() => openFile(d)}>
                      {tr("افتح الملف")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={mark.isPending}
                      aria-label={tr("تم: {{v0}}، {{v1}}", { v0: titleOf(d), v1: d.client.name })}
                      onClick={() =>
                        mark.mutate({ key: d.key, on: true, ownerId: d.client.ownerId })
                      }
                    >
                      <Check aria-hidden /> {tr("تم")}
                    </Button>
                  </DeadlineRow>
                ))}
              </ul>
            </section>
          ),
      )}
      {(silent.length > 0 || withoutCard > 0) && (
        <p className="rounded-lg bg-warning/10 p-3 text-sm">
          {tr("{{v0}} من زبائنك لم يكتبوا نظامهم الجبائي في البطاقة، فلا تظهر آجالهم.", {
            v0: silent.length + withoutCard,
          })}{" "}
          {silent.length > 0 && <bdi>{joinFacts(silent.map((c) => c.name))}</bdi>}
        </p>
      )}
      <OfficialDates />
    </div>
  );
}
