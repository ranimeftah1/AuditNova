import { accountNames } from "@/lib/tax/scf-chart";
import { useState } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Books } from "@/lib/books.functions";
import { num } from "@/lib/dz";
import { roundDzd } from "@/lib/tax/calculations";
import { tr } from "@/lib/tr";

export type LedgerRow = {
  date: string;
  reference: string | null;
  text: string;
  debit: number;
  credit: number;
  balance: number;
};

/** The movements of one account, with the balance it had before and after each. */
export function ledgerOf(books: Books, code: string) {
  const o = books.opening.find((r) => r.account_code === code);
  const opening = o ? roundDzd(o.debit - o.credit) : 0;
  let balance = opening;
  const rows: LedgerRow[] = [];
  for (const e of books.entries) {
    for (const l of e.lines) {
      if (l.account_code !== code) continue;
      balance = roundDzd(balance + l.debit - l.credit);
      rows.push({
        date: e.date,
        reference: e.reference,
        text: e.description,
        debit: l.debit,
        credit: l.credit,
        balance,
      });
    }
  }
  return { opening, rows, closing: balance };
}

/** Accounts that moved in the period, or had a balance before it. */
export const usedAccounts = (books: Books) => {
  const codes = new Set(books.period.map((r) => r.account_code));
  for (const r of books.opening) if (roundDzd(r.debit - r.credit) !== 0) codes.add(r.account_code);
  return [...codes].sort();
};

export function LedgerTab({ books }: { books: Books }) {
  const codes = usedAccounts(books);
  const [chosen, setChosen] = useState("411");
  const code = codes.includes(chosen) ? chosen : codes[0];
  if (!code) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        {tr("لا توجد حركة في هذه المدة.")}
      </p>
    );
  }
  const names = accountNames(books.accounts);
  const { opening, rows, closing } = ledgerOf(books, code);
  return (
    <div className="space-y-4">
      <div className="max-w-md space-y-1.5">
        <Label htmlFor="ledger-account">{tr("الحساب")}</Label>
        <Select value={code} onValueChange={(v) => v && setChosen(v)}>
          <SelectTrigger id="ledger-account">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {codes.map((c) => (
              <SelectItem key={c} value={c}>
                <bdi dir="ltr">
                  {c} {names.get(c)}
                </bdi>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card px-4">
        <table className="w-full min-w-[44rem] text-sm tabular-nums">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="py-2 text-start font-normal">{tr("التاريخ")}</th>
              <th className="py-2 text-start font-normal">{tr("البيان")}</th>
              <th className="py-2 text-end font-normal">{tr("مدين")}</th>
              <th className="py-2 text-end font-normal">{tr("دائن")}</th>
              <th className="py-2 text-end font-normal">{tr("الرصيد")}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b">
              <td className="py-2">
                <bdi>{books.from}</bdi>
              </td>
              <td className="py-2 text-muted-foreground">{tr("الرصيد قبل المدة")}</td>
              <td />
              <td />
              <Money n={opening} />
            </tr>
            {rows.map((r, i) => (
              <tr key={i} className="border-b">
                <td className="py-2 pe-3">
                  <bdi>{r.date}</bdi>
                </td>
                <td className="py-2 pe-3">
                  <bdi>{r.text}</bdi>
                </td>
                <Money n={r.debit} blank />
                <Money n={r.credit} blank />
                <Money n={r.balance} />
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td className="py-2" colSpan={4}>
                {tr("الرصيد في {{v0}}", { v0: books.to })}
              </td>
              <Money n={closing} />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">{tr("رصيد موجب: مدين. رصيد سالب: دائن.")}</p>
    </div>
  );
}

export function Money({ n, blank }: { n: number; blank?: boolean }) {
  return (
    <td className="whitespace-nowrap py-2 ps-3 text-end">
      <bdi dir="ltr">{blank && n === 0 ? "" : num(n)}</bdi>
    </td>
  );
}
