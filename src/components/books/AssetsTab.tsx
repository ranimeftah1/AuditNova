import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BookCheck, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/Field";
import { NumberInput } from "@/components/memo/NumberInput";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import {
  bookDepreciation,
  deleteAsset,
  readAssets,
  saveAsset,
  type AssetsPage,
} from "@/lib/assets.functions";
import { dz, num } from "@/lib/dz";
import { roundDzd } from "@/lib/tax/calculations";
import { ASSET_ACCOUNTS, assetYear, inYear, type AssetAccount } from "@/lib/tax/depreciation";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

type Draft = {
  id?: string;
  name: string;
  account: AssetAccount;
  in_service: string;
  cost_dzd: number;
  years: number | null;
  out_on: string | null;
  invoice_id: string | null;
};

/** What the company owns to last, and the part of the cost the year carries. */
export function AssetsTab({ year, refresh }: { year: number; refresh: () => void }) {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const readFn = useTypedServerFn(readAssets);
  const removeFn = useTypedServerFn(deleteAsset);
  const bookFn = useTypedServerFn(bookDepreciation);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data, error } = useQuery({
    queryKey: ["scf-books", "assets", ownerArg.ownerId ?? "me", year],
    queryFn: () => readFn({ year, ...ownerArg }),
  });
  const changed = () => {
    setDraft(null);
    void qc.invalidateQueries({ queryKey: ["scf-books"] });
    refresh();
  };
  const fail = (e: Error) => toast.error(tr(e.message));
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id, ...ownerArg }),
    onSuccess: () => {
      setRemoving(null);
      toast.success(tr("حُذف من الجدول"));
      changed();
    },
    onError: fail,
  });
  const book = useMutation({
    mutationFn: () => bookFn({ year, ...ownerArg }),
    onSuccess: ({ amount }) => {
      toast.success(
        amount
          ? tr("كُتب قيد اهتلاك {{v0}}: {{v1}} دج", { v0: year, v1: dz(amount) })
          : tr("لا اهتلاك في {{v0}}، فلا قيد.", { v0: year }),
      );
      changed();
    },
    onError: fail,
  });
  if (error) return <p className="text-destructive">{tr((error as Error).message)}</p>;
  if (!data) return <Skeleton className="h-64 w-full rounded-xl" />;
  const rows = data.assets.filter((a) => inYear(a, year));
  const sums = rows.map((a) => assetYear(a, year));
  const charge = roundDzd(sums.reduce((s, r) => s + r.charge, 0));
  const upToDate = (data.booked ?? 0) === charge;
  const blank: Draft = {
    name: "",
    account: "218",
    in_service: `${year}-01-01`,
    cost_dzd: 0,
    years: ASSET_ACCOUNTS["218"].years,
    out_on: null,
    invoice_id: null,
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 className="text-lg font-bold">{tr("التثبيتات والاهتلاك")}</h2>
          <p className="text-muted-foreground">
            {tr(
              "ما تشتريه ليبقى سنوات لا يُحسب كله في سنة الشراء: كل سنة تحمل جزءاً من ثمنه، بالتساوي وحسب الأيام.",
            )}
          </p>
        </div>
        {!draft && (
          <Button onClick={() => setDraft(blank)}>
            <Plus aria-hidden /> {tr("أضف تثبيتاً")}
          </Button>
        )}
      </div>
      {draft && <AssetForm start={draft} close={() => setDraft(null)} saved={changed} />}
      {data.missing.length > 0 && !draft && (
        <Missing
          missing={data.missing}
          add={(m) =>
            setDraft({
              ...blank,
              name: m.name.slice(0, 200),
              account: m.account,
              in_service: m.date,
              cost_dzd: m.cost,
              years: ASSET_ACCOUNTS[m.account].years,
              invoice_id: m.invoiceId,
            })
          }
        />
      )}
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {tr("لا تثبيتات في {{v0}}. أضف الآلات والسيارات والحواسيب التي تملكها المؤسسة.", {
            v0: year,
          })}
        </p>
      ) : (
        <ul className="rounded-xl border bg-card">
          {rows.map((a, i) => (
            <li
              key={a.id}
              className="grid gap-x-6 gap-y-2 border-t p-4 first:border-t-0 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center"
            >
              <div>
                <p className="font-semibold">
                  <bdi>{a.name}</bdi>
                </p>
                <p className="text-sm text-muted-foreground">
                  {tr(ASSET_ACCOUNTS[a.account as AssetAccount].name)}{" "}
                  <bdi dir="ltr">({a.account})</bdi>.{" "}
                  {a.years
                    ? tr("من {{v0}}، المدة بالسنوات: {{v1}}.", { v0: a.in_service, v1: a.years })
                    : tr("من {{v0}}.", { v0: a.in_service })}
                  {a.out_on && ` ${tr("خرج في {{v0}}.", { v0: a.out_on })}`}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm tabular-nums sm:grid-cols-4">
                {(
                  [
                    ["ثمن الشراء", a.cost_dzd],
                    ["اهتلاك السنة", sums[i].charge],
                    ["مجموع الاهتلاك", sums[i].counted],
                    ["القيمة الباقية", sums[i].net],
                  ] as const
                ).map(([name, n]) => (
                  <div key={name}>
                    <dt className="text-muted-foreground">{tr(name)}</dt>
                    <dd className="font-semibold">
                      <bdi dir="ltr">{num(Math.round(n))}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="flex gap-1 lg:justify-end">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={tr("عدّل {{v0}}", { v0: a.name })}
                  onClick={() => setDraft({ ...a, account: a.account as AssetAccount })}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  disabled={remove.isPending}
                  aria-label={tr("احذف {{v0}}", { v0: a.name })}
                  onClick={() => setRemoving(a)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-start">
              {tr("حذف «{{v0}}» من الجدول؟", { v0: removing?.name })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start">
              {tr("إذا بيع أو أُتلف فلا تحذفه: افتحه واكتب تاريخ خروجه، ليبقى اهتلاك سنواته.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("أبقِه")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(removing.id);
              }}
            >
              {tr("احذفه")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {(rows.length > 0 || data.booked !== null) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
          <div>
            <p className="font-semibold">
              {tr("اهتلاك {{v0}}: {{v1}} دج", { v0: year, v1: dz(charge) })}
            </p>
            <p className="text-sm text-muted-foreground">
              {data.booked === null
                ? tr("قيده لم يُكتب بعد. يُكتب بتاريخ 31 ديسمبر، قبل إقفال الشهر.")
                : upToDate
                  ? tr("قيده مكتوب بتاريخ 31 ديسمبر (681 / 28).")
                  : tr("القيد المكتوب فيه {{v0}} دج: أعد كتابته.", { v0: dz(data.booked) })}
            </p>
          </div>
          {!(data.booked !== null && upToDate) && (
            <Button
              variant="outline"
              disabled={book.isPending || data.closed}
              onClick={() => book.mutate()}
            >
              {book.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <BookCheck aria-hidden />
              )}
              {tr("اكتب قيد الاهتلاك")}
            </Button>
          )}
          {data.closed && !upToDate && (
            <p className="w-full text-sm text-destructive">
              {tr("ديسمبر {{v0}} مقفل. أعد فتحه لتكتب القيد.", { v0: year })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Missing({
  missing,
  add,
}: {
  missing: AssetsPage["missing"];
  add: (m: AssetsPage["missing"][number]) => void;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-warning/50 bg-warning/10 p-4">
      <h3 className="font-semibold">{tr("اشتريتها ولم تدخل الجدول بعد")}</h3>
      <ul className="space-y-2">
        {missing.slice(0, 8).map((m) => (
          <li key={m.invoiceId} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <bdi>{m.name}</bdi>{" "}
              <span className="text-sm text-muted-foreground">
                {tr("الفاتورة {{v0}}، {{v1}} دج", { v0: m.number, v1: dz(m.cost) })}
              </span>
            </span>
            <Button size="sm" variant="outline" onClick={() => add(m)}>
              <Plus aria-hidden /> {tr("أدخلها")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AssetForm({
  start,
  close,
  saved,
}: {
  start: Draft;
  close: () => void;
  saved: () => void;
}) {
  const ownerArg = useOwnerArg();
  const saveFn = useTypedServerFn(saveAsset);
  const [d, setD] = useState(start);
  const [asked, setAsked] = useState(false);
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const land = d.account === "211";
  const errors = {
    name: d.name.trim().length < 2 && tr("اكتب ما هو: سيارة، آلة، حاسوب…"),
    cost: !(d.cost_dzd > 0) && tr("اكتب ثمن الشراء."),
    years: !land && !((d.years ?? 0) >= 1 && (d.years ?? 0) <= 50) && tr("من سنة إلى 50 سنة."),
    out: Boolean(d.out_on) && d.out_on! < d.in_service && tr("الخروج قبل الاستعمال. صحّح أحدهما."),
  };
  const save = useMutation({
    mutationFn: () => saveFn({ ...d, years: land ? null : d.years, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُفظ في الجدول"));
      saved();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!Object.values(errors).some(Boolean)) return save.mutate();
        const form = e.currentTarget as HTMLFormElement;
        requestAnimationFrame(() =>
          form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        );
      }}
      className="space-y-5 rounded-xl border bg-card p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3">
          <Field id="asset-name" label={tr("ما هو")} error={asked && errors.name}>
            <Input
              id="asset-name"
              dir="auto"
              maxLength={200}
              aria-invalid={asked && Boolean(errors.name)}
              value={d.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>
        </div>
        <Field id="asset-kind" label={tr("الصنف")}>
          <Select
            value={d.account}
            onValueChange={(v) =>
              v &&
              patch({
                account: v as AssetAccount,
                years: ASSET_ACCOUNTS[v as AssetAccount].years,
              })
            }
          >
            <SelectTrigger id="asset-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(ASSET_ACCOUNTS) as AssetAccount[])
                .sort()
                .reverse()
                .map((a) => (
                  <SelectItem key={a} value={a}>
                    {tr(ASSET_ACCOUNTS[a].name)} <bdi dir="ltr">({a})</bdi>
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          id="asset-cost"
          label={tr("ثمن الشراء دون TVA (دج)")}
          error={asked && errors.cost}
          help={tr("مع مصاريف النقل والتركيب. إن لم تُسترجع TVA فأدخلها في الثمن.")}
        >
          <NumberInput
            id="asset-cost"
            aria-invalid={asked && Boolean(errors.cost)}
            value={d.cost_dzd}
            onChange={(cost_dzd) => patch({ cost_dzd })}
          />
        </Field>
        {!land && (
          <Field
            id="asset-years"
            label={tr("مدة الاستعمال بالسنوات")}
            error={asked && errors.years}
            help={tr("مدة مقترحة. اكتب المدة الحقيقية، واسأل محاسبك عن المدة المقبولة جبائياً.")}
          >
            <NumberInput
              id="asset-years"
              aria-invalid={asked && Boolean(errors.years)}
              value={d.years ?? 0}
              onChange={(years) => patch({ years })}
            />
          </Field>
        )}
        <Field id="asset-from" label={tr("تاريخ بداية الاستعمال")}>
          <Input
            id="asset-from"
            type="date"
            value={d.in_service}
            onChange={(e) => e.target.value && patch({ in_service: e.target.value })}
          />
        </Field>
        <Field
          id="asset-out"
          label={tr("تاريخ الخروج")}
          error={errors.out}
          help={tr("إذا بيع أو أُتلف. سجّل البيع أيضاً بقيد في اليومية.")}
        >
          <Input
            id="asset-out"
            type="date"
            aria-invalid={Boolean(errors.out)}
            value={d.out_on ?? ""}
            onChange={(e) => patch({ out_on: e.target.value || null })}
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {tr("احفظ في الجدول")}
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          {tr("إلغاء")}
        </Button>
      </div>
    </form>
  );
}
