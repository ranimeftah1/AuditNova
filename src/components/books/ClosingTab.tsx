import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Loader2, Lock, LockOpen, TriangleAlert } from "lucide-react";
import { NumberInput } from "@/components/memo/NumberInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { checkMonth, closeMonth, reopenMonth, type Books } from "@/lib/books.functions";
import { dz } from "@/lib/dz";
import { fmtDate, fmtMonth, joinFacts } from "@/lib/format-time";
import { isIfu } from "@/lib/tax/deadlines";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

const split = (key: string) => key.split("-").map(Number) as [year: number, month: number];
const nameOf = (key: string) => fmtMonth(...split(key));

/** Closing a month: the checks, the stock left, then nothing in it changes any more. */
export function ClosingTab({ books, refresh }: { books: Books; refresh: () => void }) {
  const now = new Date(Date.now() + 3_600_000).toISOString().slice(0, 7);
  const ready = books.openMonths.filter((k) => k < now);
  const [chosen, setChosen] = useState("");
  const key = ready.includes(chosen) ? chosen : ready[0];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="space-y-5 rounded-xl border bg-card p-5">
        <div>
          <h2 className="text-lg font-bold">{tr("أقفل شهراً")}</h2>
          <p className="text-muted-foreground">
            {tr(
              "بعد الإقفال لا يُضاف ولا يُعدّل ولا يُحذف أي شيء بتاريخ هذا الشهر، لا منك ولا من محاسبك. ما تكتشفه لاحقاً تصححه بقيد جديد.",
            )}
          </p>
        </div>
        {key ? (
          <>
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="closing-month">{tr("الشهر")}</Label>
              <Select value={key} onValueChange={(v) => v && setChosen(v)}>
                <SelectTrigger id="closing-month">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ready.map((k) => (
                    <SelectItem key={k} value={k}>
                      {nameOf(k)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Checks key={key} month={key} refresh={refresh} />
          </>
        ) : (
          <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">
            {tr("لا يوجد شهر منتهٍ ينتظر الإقفال.")}
          </p>
        )}
      </section>
      <Closed books={books} refresh={refresh} />
    </div>
  );
}

function Checks({ month, refresh }: { month: string; refresh: () => void }) {
  const [year, m] = split(month);
  const ownerArg = useOwnerArg();
  const checkFn = useTypedServerFn(checkMonth);
  const closeFn = useTypedServerFn(closeMonth);
  // Null until it is typed: an uncounted stock is not a stock of zero.
  const [goods, setGoods] = useState<number | null>(null);
  const [materials, setMaterials] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const args = { year, month: m, ...ownerArg };
  const { data: c, error } = useQuery({
    queryKey: ["closing-check", month, ownerArg.ownerId ?? "me"],
    queryFn: () => checkFn(args),
    staleTime: 0,
  });
  const close = useMutation({
    mutationFn: () => closeFn({ ...args, stockGoods: goods ?? 0, stockMaterials: materials ?? 0 }),
    onSuccess: () => {
      toast.success(tr("أُقفل {{v0}}", { v0: nameOf(month) }));
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  if (error) return <p className="text-destructive">{tr((error as Error).message)}</p>;
  if (!c) return <Skeleton className="h-48" />;
  const stock = [
    {
      id: "goods",
      label: tr("قيمة البضائع الباقية في آخر الشهر"),
      at: c.goods,
      value: goods,
      set: setGoods,
    },
    {
      id: "materials",
      label: tr("قيمة المواد الأولية الباقية في آخر الشهر"),
      at: c.materials,
      value: materials,
      set: setMaterials,
    },
  ].filter((s) => s.at.opening !== 0 || s.at.bought !== 0);
  // A flat-rate company and the months inside a quarter have no monthly return.
  const noReturn = isIfu(c.regime) || (c.regime === "simplified" && m % 3 !== 0);
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        const empty = stock.find((s) => s.value === null);
        if (!empty) return close.mutate();
        document.getElementById(`stock-${empty.id}`)?.focus();
      }}
      className="space-y-5"
    >
      <ul className="space-y-2">
        <Item ok>
          {tr("فواتير الشهر: {{v0}}. كشوف الأجر: {{v1}}.", { v0: c.invoices, v1: c.slips })}{" "}
          <Link to="/dashboard/invoices" className="font-medium text-primary underline">
            {tr("راجع الفواتير")}
          </Link>
        </Item>
        <Item ok={c.balanced}>
          {c.balanced ? tr("القيود متوازنة.") : tr("القيود غير متوازنة. صحّحها قبل الإقفال.")}
        </Item>
        {!noReturn && (
          <Item ok={c.g50 === "validated"}>
            {
              {
                validated: tr("تصريح G50 مصادق عليه."),
                waiting: tr("تصريح G50 ينتظر موافقة صاحب المؤسسة. لا يُقفل الشهر قبل جوابه."),
                draft: tr("تصريح G50 ما زال مسودة."),
                none: tr("لم يُحضَّر تصريح G50 لهذا الشهر."),
              }[c.g50]
            }{" "}
            {c.g50 !== "validated" && (
              <Link to="/dashboard/g50" className="font-medium text-primary underline">
                {tr("افتح G50")}
              </Link>
            )}
          </Item>
        )}
        {c.earlier.length > 0 && (
          <Item ok={false}>
            {tr("تُقفل معه أشهر سابقة ما زالت مفتوحة: {{v0}}.", {
              v0: joinFacts(c.earlier.map(nameOf)),
            })}
          </Item>
        )}
      </ul>
      {stock.length > 0 && (
        <fieldset className="space-y-4 rounded-lg bg-muted/50 p-4">
          <legend className="sr-only">{tr("جرد المخزون")}</legend>
          <p className="text-sm">
            {tr(
              "عدّ ما بقي في المخزن واكتب قيمته بسعر الشراء. الباقي من المشتريات يصبح تكلفة ما بعته أو استعملته.",
            )}
          </p>
          {stock.map((s) => (
            <div key={s.id} className="space-y-1.5">
              <Label htmlFor={`stock-${s.id}`}>{s.label}</Label>
              <NumberInput
                id={`stock-${s.id}`}
                className="max-w-xs"
                aria-describedby={`stock-${s.id}-help`}
                aria-invalid={asked && s.value === null}
                value={s.value ?? 0}
                onChange={s.set}
              />
              {asked && s.value === null && (
                <p role="alert" className="text-sm text-destructive">
                  {tr("اكتب القيمة، ولو كانت 0.")}
                </p>
              )}
              <p id={`stock-${s.id}-help`} className="text-sm text-muted-foreground">
                {tr("كان عندك {{v0}} دج، واشتريت {{v1}} دج.", {
                  v0: dz(s.at.opening),
                  v1: dz(s.at.bought),
                })}
              </p>
            </div>
          ))}
        </fieldset>
      )}
      <Button type="submit" disabled={close.isPending || !c.balanced || c.g50 === "waiting"}>
        {close.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Lock aria-hidden />}
        {tr("أقفل {{v0}}", { v0: nameOf(month) })}
      </Button>
    </form>
  );
}

function Item({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      {ok ? (
        <Check className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
      ) : (
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
      )}
      <span>{children}</span>
    </li>
  );
}

function Closed({ books, refresh }: { books: Books; refresh: () => void }) {
  const reopenFn = useTypedServerFn(reopenMonth);
  const reopen = useMutation({
    mutationFn: (key: string) => {
      const [year, month] = split(key);
      return reopenFn({ year, month });
    },
    onSuccess: () => {
      toast.success(tr("فُتح الشهر من جديد"));
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-lg font-bold">{tr("أشهر مقفلة")}</h2>
      {books.closings.length === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">{tr("لم يُقفل أي شهر بعد.")}</p>
      )}
      <ul className="mt-2">
        {books.closings.map((c, i) => (
          <li key={c.key} className="space-y-1 border-t py-3 first:border-t-0">
            <p className="flex items-center gap-2 font-medium">
              <Lock className="h-4 w-4 text-muted-foreground" aria-hidden /> {nameOf(c.key)}
            </p>
            <p className="text-sm text-muted-foreground">
              {c.byOwner
                ? tr("أقفله صاحب المؤسسة في {{v0}}", { v0: fmtDate(c.closedAt) })
                : tr("أقفله المحاسب في {{v0}}", { v0: fmtDate(c.closedAt) })}
            </p>
            {i === 0 && books.isOwner && (
              <Button
                size="sm"
                variant="outline"
                disabled={reopen.isPending}
                onClick={() => reopen.mutate(c.key)}
              >
                <LockOpen aria-hidden /> {tr("أعد فتحه")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {books.closings.length > 0 && !books.isOwner && (
        <p className="border-t pt-3 text-sm text-muted-foreground">
          {tr("صاحب المؤسسة وحده يعيد فتح شهر مقفل.")}
        </p>
      )}
    </section>
  );
}
