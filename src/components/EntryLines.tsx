import { tr } from "@/lib/tr";

type Line = { account_code: string; label?: string | null; debit: number; credit: number };

/** Books keep the centimes, and leave an empty side empty. */
const amount = (n: number) =>
  n ? n.toLocaleString("fr-DZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";

/** Lines of a journal entry: account, wording, debit, credit. */
export function EntryLines({ lines, labels }: { lines: Line[]; labels?: Map<string, string> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-muted-foreground text-xs border-b">
            <th className="py-1 pe-3 text-start font-normal">{tr("الحساب")}</th>
            <th className="py-1 pe-3 text-start font-normal">{tr("البيان")}</th>
            <th className="text-end font-normal py-1">{tr("مدين")}</th>
            <th className="text-end font-normal py-1">{tr("دائن")}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="border-b last:border-0">
              <td className="py-1 pe-3 font-mono">
                <bdi>{l.account_code}</bdi>
              </td>
              <td className="py-1 pe-3 text-muted-foreground">
                {labels?.get(l.account_code) || l.label}
              </td>
              <td className="py-1 text-end">
                <bdi dir="ltr">{amount(Number(l.debit))}</bdi>
              </td>
              <td className="py-1 text-end">
                <bdi dir="ltr">{amount(Number(l.credit))}</bdi>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
