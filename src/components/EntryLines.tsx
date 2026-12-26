import { dateLocale, tr } from "@/lib/tr";

type Line = { account_code: string; label?: string | null; debit: number; credit: number };

const num = (n: number) =>
  n ? new Intl.NumberFormat(dateLocale(), { minimumFractionDigits: 2 }).format(n) : "";

/** Lines of a journal entry: account, wording, debit, credit. */
export function EntryLines({ lines, labels }: { lines: Line[]; labels?: Map<string, string> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-muted-foreground text-xs border-b">
            <th className="text-start font-normal py-1">{tr("الحساب")}</th>
            <th className="text-start font-normal py-1">{tr("البيان")}</th>
            <th className="text-end font-normal py-1">{tr("مدين")}</th>
            <th className="text-end font-normal py-1">{tr("دائن")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b last:border-0">
              <td className="py-1 font-mono">
                <bdi>{l.account_code}</bdi>
              </td>
              <td className="py-1 text-muted-foreground">
                {labels?.get(l.account_code) || l.label}
              </td>
              <td className="py-1 text-end">{num(Number(l.debit))}</td>
              <td className="py-1 text-end">{num(Number(l.credit))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
