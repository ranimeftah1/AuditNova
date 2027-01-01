import { accountNames } from "@/lib/tax/scf-chart";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Undo2 } from "lucide-react";
import { EntryLines } from "@/components/EntryLines";
import { NumberInput } from "@/components/memo/NumberInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOwnerArg } from "@/lib/acting-client";
import { deleteJournalEntry, type BookEntry, type Books } from "@/lib/books.functions";
import { dz, num } from "@/lib/dz";
import { upsertJournalEntry } from "@/lib/tax.functions";
import { roundDzd } from "@/lib/tax/calculations";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

const SOURCES: Record<string, string> = {
  invoice: "من فاتورة",
  payment: "من دفعة",
  payroll: "من الأجور",
  g50: "من G50",
  stock: "من جرد المخزون",
};

type Line = { account_code: string; label: string; debit: number; credit: number };
type Draft = { entry_date: string; reference: string; description: string; lines: Line[] };
const emptyLine = (): Line => ({ account_code: "", label: "", debit: 0, credit: 0 });
const SHOWN = 60;

export function JournalTab({ books, refresh }: { books: Books; refresh: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [all, setAll] = useState(false);
  const { entries } = books;
  const shown = all ? entries : entries.slice(0, SHOWN);
  const today = new Date().toISOString().slice(0, 10);

  const blank = (): Draft => ({
    entry_date: today < books.from || today > books.to ? books.to : today,
    reference: "",
    description: "",
    lines: [emptyLine(), emptyLine()],
  });
  /** A closed month is corrected by an opposite entry, never by a change. */
  const reverse = (e: BookEntry): Draft => ({
    entry_date: today,
    reference: e.reference ?? "",
    description: `Contre-passation — ${e.description}`.slice(0, 500),
    lines: e.lines.map((l) => ({
      account_code: l.account_code,
      label: l.label ?? "",
      debit: l.credit,
      credit: l.debit,
    })),
  });

  return (
    <div className="space-y-4">
      {draft ? (
        <EntryForm
          key={draft.description + draft.reference}
          books={books}
          start={draft}
          close={() => setDraft(null)}
          refresh={refresh}
        />
      ) : (
        <Button onClick={() => setDraft(blank())}>
          <Plus aria-hidden /> {tr("قيد جديد")}
        </Button>
      )}
      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {tr("لا توجد قيود في هذه المدة. كل فاتورة أو كشف أجر تحفظه يُكتب قيده هنا وحده.")}
        </p>
      ) : (
        <ul className="space-y-3">
          {shown.map((e) => (
            <Entry
              key={e.id}
              entry={e}
              closed={books.closings.some((c) => c.key === e.date.slice(0, 7))}
              refresh={refresh}
              onReverse={() => {
                setDraft(reverse(e));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          ))}
        </ul>
      )}
      {!all && entries.length > SHOWN && (
        <Button variant="outline" onClick={() => setAll(true)}>
          {tr("اعرض القيود الباقية ({{v0}})", { v0: entries.length - SHOWN })}
        </Button>
      )}
      {books.cut && (
        <p className="text-sm text-muted-foreground">
          {tr("المدة طويلة: تظهر أول 5000 قيد فقط. اختر شهراً لترى قيوده كلها.")}
        </p>
      )}
    </div>
  );
}

function Entry({
  entry: e,
  closed,
  refresh,
  onReverse,
}: {
  entry: BookEntry;
  closed: boolean;
  refresh: () => void;
  onReverse: () => void;
}) {
  const ownerArg = useOwnerArg();
  const removeFn = useTypedServerFn(deleteJournalEntry);
  const remove = useMutation({
    mutationFn: () => removeFn({ id: e.id, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُذف القيد"));
      refresh();
    },
    onError: (x: Error) => toast.error(tr(x.message)),
  });
  return (
    <li className="space-y-2 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium" dir="auto">
            {e.description}
          </p>
          <p className="text-muted-foreground tabular-nums">
            <bdi>{e.date}</bdi>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Badge variant={e.source ? "secondary" : "outline"} className="font-normal">
            {e.source ? tr(SOURCES[e.source] ?? "آلي") : tr("يدوي")}
          </Badge>
          {!e.source && !closed && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={tr("احذف القيد")}
              title={tr("احذف القيد")}
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              <Trash2 aria-hidden />
            </Button>
          )}
          {closed && (
            <Button size="sm" variant="ghost" onClick={onReverse}>
              <Undo2 aria-hidden /> {tr("اعكس القيد")}
            </Button>
          )}
        </div>
      </div>
      <EntryLines lines={e.lines} />
    </li>
  );
}

function EntryForm({
  books,
  start,
  close,
  refresh,
}: {
  books: Books;
  start: Draft;
  close: () => void;
  refresh: () => void;
}) {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const saveFn = useTypedServerFn(upsertJournalEntry);
  const [d, setD] = useState(start);
  const [asked, setAsked] = useState(false);
  const known = accountNames(books.accounts);
  const lines = d.lines.filter((l) => l.account_code || l.debit || l.credit);
  const sum = (k: "debit" | "credit") => roundDzd(lines.reduce((s, l) => s + l[k], 0));
  const gap = roundDzd(sum("debit") - sum("credit"));
  const problem =
    lines.length < 2
      ? tr("القيد يحتاج سطرين على الأقل.")
      : lines.some((l) => !known.has(l.account_code))
        ? tr("حساب غير موجود في مدونتك. اختره من القائمة أو أضفه من «الحسابات».")
        : gap !== 0
          ? tr("القيد غير متوازن: الفرق {{v0}} دج.", { v0: dz(Math.abs(gap)) })
          : sum("debit") === 0
            ? tr("اكتب المبالغ.")
            : !d.description.trim()
              ? tr("اكتب وصف القيد.")
              : null;
  const save = useMutation({
    mutationFn: () =>
      saveFn({
        ...d,
        reference: d.reference || null,
        lines: lines.map((l) => ({
          ...l,
          label: l.label || known.get(l.account_code) || "",
        })),
        ...ownerArg,
      }),
    onSuccess: () => {
      toast.success(tr("سُجّل القيد"));
      void qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      refresh();
      close();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const setLine = (i: number, patch: Partial<Line>) =>
    setD({ ...d, lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!problem) save.mutate();
      }}
      className="space-y-4 rounded-xl border bg-card p-4"
    >
      <h2 className="font-semibold">{tr("قيد جديد")}</h2>
      <div className="grid gap-4 md:grid-cols-[10rem_10rem_minmax(0,1fr)]">
        <div className="space-y-1.5">
          <Label htmlFor="entry-date">{tr("التاريخ")}</Label>
          <Input
            id="entry-date"
            type="date"
            required
            value={d.entry_date}
            onChange={(e) => setD({ ...d, entry_date: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="entry-ref">{tr("المرجع")}</Label>
          <Input
            id="entry-ref"
            dir="auto"
            maxLength={50}
            value={d.reference}
            onChange={(e) => setD({ ...d, reference: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="entry-text">{tr("الوصف")}</Label>
          <Input
            id="entry-text"
            dir="auto"
            maxLength={500}
            value={d.description}
            onChange={(e) => setD({ ...d, description: e.target.value })}
          />
        </div>
      </div>
      <datalist id="my-accounts">
        {[...known].map(([code, label]) => (
          <option key={code} value={code}>
            {label}
          </option>
        ))}
      </datalist>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <thead>
            <tr className="text-start text-muted-foreground">
              <th className="w-28 pb-1 text-start font-normal">{tr("الحساب")}</th>
              <th className="pb-1 text-start font-normal">{tr("البيان")}</th>
              <th className="w-36 pb-1 text-start font-normal">{tr("مدين")}</th>
              <th className="w-36 pb-1 text-start font-normal">{tr("دائن")}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={i}>
                <td className="p-1 ps-0">
                  <Input
                    list="my-accounts"
                    dir="ltr"
                    inputMode="numeric"
                    aria-label={tr("الحساب، السطر {{v0}}", { v0: i + 1 })}
                    value={l.account_code}
                    onChange={(e) => setLine(i, { account_code: e.target.value.trim() })}
                  />
                </td>
                <td className="p-1">
                  <Input
                    dir="auto"
                    aria-label={tr("البيان، السطر {{v0}}", { v0: i + 1 })}
                    placeholder={known.get(l.account_code) ?? ""}
                    maxLength={200}
                    value={l.label}
                    onChange={(e) => setLine(i, { label: e.target.value })}
                  />
                </td>
                <td className="p-1">
                  <NumberInput
                    aria-label={tr("مدين، السطر {{v0}}", { v0: i + 1 })}
                    value={l.debit}
                    onChange={(n) => setLine(i, { debit: n, ...(n ? { credit: 0 } : {}) })}
                  />
                </td>
                <td className="p-1">
                  <NumberInput
                    aria-label={tr("دائن، السطر {{v0}}", { v0: i + 1 })}
                    value={l.credit}
                    onChange={(n) => setLine(i, { credit: n, ...(n ? { debit: 0 } : {}) })}
                  />
                </td>
                <td className="p-1 pe-0">
                  {d.lines.length > 2 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={tr("احذف السطر {{v0}}", { v0: i + 1 })}
                      onClick={() => setD({ ...d, lines: d.lines.filter((_, j) => j !== i) })}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold tabular-nums">
              <td className="pt-2" colSpan={2}>
                {tr("المجموع")}
              </td>
              <td className="px-1 pt-2">
                <bdi dir="ltr">{num(sum("debit"))}</bdi>
              </td>
              <td className="px-1 pt-2">
                <bdi dir="ltr">{num(sum("credit"))}</bdi>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {asked && problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {tr("سجّل القيد")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setD({ ...d, lines: [...d.lines, emptyLine()] })}
        >
          <Plus aria-hidden /> {tr("سطر آخر")}
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          {tr("إلغاء")}
        </Button>
      </div>
    </form>
  );
}
