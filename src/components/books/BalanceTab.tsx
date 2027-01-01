import { accountNames } from "@/lib/tax/scf-chart";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { Money, usedAccounts } from "@/components/books/LedgerTab";
import type { Books } from "@/lib/books.functions";
import { roundDzd } from "@/lib/tax/calculations";
import { tr } from "@/lib/tr";

/** Opening balance, movements and closing balance of every account. */
export function balanceRows(books: Books) {
  const at = (rows: Books["period"], code: string) =>
    rows.find((r) => r.account_code === code) ?? { debit: 0, credit: 0 };
  return usedAccounts(books).map((code) => {
    const o = at(books.opening, code);
    const p = at(books.period, code);
    const opening = roundDzd(o.debit - o.credit);
    return {
      code,
      opening,
      debit: p.debit,
      credit: p.credit,
      closing: roundDzd(opening + p.debit - p.credit),
    };
  });
}

export function BalanceTab({ books }: { books: Books }) {
  const rows = balanceRows(books);
  const names = accountNames(books.accounts);
  const sum = (k: "debit" | "credit") => roundDzd(rows.reduce((s, r) => s + r[k], 0));
  const even = Math.abs(sum("debit") - sum("credit")) < 0.01;
  if (!rows.length) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        {tr("لا توجد حركة في هذه المدة.")}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-2 font-medium">
        {even ? (
          <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
        ) : (
          <TriangleAlert className="h-5 w-5 text-destructive" aria-hidden />
        )}
        {even ? tr("الميزان متوازن") : tr("الميزان غير متوازن. راجع القيود اليدوية.")}
      </p>
      <div className="overflow-x-auto rounded-xl border bg-card px-4">
        <table className="w-full min-w-[46rem] text-sm tabular-nums">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 text-start font-normal">{tr("الحساب")}</th>
              <th className="py-2 text-start font-normal">{tr("التسمية")}</th>
              <th className="py-2 text-end font-normal">{tr("قبل المدة")}</th>
              <th className="py-2 text-end font-normal">{tr("مدين")}</th>
              <th className="py-2 text-end font-normal">{tr("دائن")}</th>
              <th className="py-2 text-end font-normal">{tr("الرصيد")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-b">
                <td className="py-2 font-medium">
                  <bdi dir="ltr">{r.code}</bdi>
                </td>
                <td className="py-2 text-muted-foreground">
                  <bdi>{names.get(r.code) ?? "—"}</bdi>
                </td>
                <Money n={r.opening} blank />
                <Money n={r.debit} blank />
                <Money n={r.credit} blank />
                <Money n={r.closing} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="py-2" colSpan={3}>
                {tr("المجموع")}
              </td>
              <Money n={sum("debit")} />
              <Money n={sum("credit")} />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
