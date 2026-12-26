import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { DeadlineRow } from "@/components/deadlines/DeadlineRow";
import { todayIso } from "@/components/invoices/model";
import { getDeadlines } from "@/lib/deadlines.functions";
import { agendaOf } from "@/lib/tax/deadlines";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

/** The three next dates, on the home page of a company or of an accountant. */
export function NextDeadlines({ clients }: { clients: boolean }) {
  const readFn = useTypedServerFn(getDeadlines);
  const { data } = useQuery({
    queryKey: ["deadlines", clients ? "clients" : "me"],
    queryFn: () => readFn(clients ? { clients: true } : {}),
  });
  const today = todayIso();
  const rows = (data?.calendars ?? [])
    .flatMap((c) => agendaOf(c, today, 45).items.map((d) => ({ ...d, client: c })))
    .filter((d) => d.state !== "done")
    .sort((a, b) => a.due.localeCompare(b.due));
  if (!rows.length) return null;
  return (
    <section aria-labelledby="next-deadlines" className="rounded-xl border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="next-deadlines" className="text-lg font-bold">
          {clients ? tr("أقرب آجال زبائنك") : tr("أقرب آجالك")}
        </h2>
        <Link
          to="/dashboard/deadlines"
          className="text-sm font-medium text-primary hover:underline"
        >
          {rows.length > 3 ? tr("كل الآجال ({{v0}})", { v0: rows.length }) : tr("كل الآجال")}
        </Link>
      </div>
      <ul>
        {rows.slice(0, 3).map((d) => (
          <DeadlineRow
            key={d.client.ownerId + d.key}
            item={d}
            today={today}
            company={clients ? d.client.name : undefined}
          />
        ))}
      </ul>
    </section>
  );
}
