import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Banknote,
  FileSpreadsheet,
  Mail,
  MoreHorizontal,
  Pencil,
  Printer,
  Trash2,
  Undo2,
} from "lucide-react";
import { isSale, partyOf, type Company, type InvoiceView } from "@/components/invoices/model";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useOwnerArg } from "@/lib/acting-client";
import { dz, num } from "@/lib/dz";
import { comma } from "@/lib/format-time";
import { deleteInvoice } from "@/lib/tax.functions";
import type { InvoiceTotals } from "@/lib/tax/calculations";
import { exportInvoiceExcel, exportInvoicePdf } from "@/lib/tax/export-invoice-pdf";
import { ageing, AGES, type Age, type PaymentMethod } from "@/lib/tax/invoicing";
import { roundDzd } from "@/lib/tax/calculations";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const AGE_NAMES: Record<Age, string> = {
  not_due: "لم يحن أجله",
  to30: "متأخر حتى 30 يوماً",
  to60: "31 إلى 60 يوماً",
  to90: "61 إلى 90 يوماً",
  over90: "أكثر من 90 يوماً",
};

const left = (views: InvoiceView[]) => roundDzd(views.reduce((s, v) => s + v.left, 0));

/** What customers owe, by age, and what is owed to suppliers. */
export function Owed({ views }: { views: InvoiceView[] }) {
  const sales = views.filter((v) => isSale(v.invoice) && v.left > 0);
  const buys = views.filter((v) => !isSale(v.invoice) && v.left > 0);
  if (!sales.length && !buys.length) return null;
  const ages = ageing(sales);
  return (
    <section
      aria-label={tr("المبالغ التي لم تُدفع")}
      className="grid gap-6 rounded-xl border bg-card p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
    >
      <div>
        <h2 className="text-muted-foreground">{tr("لك عند الزبائن")}</h2>
        <p className="text-2xl font-bold tabular-nums">
          {tr("{{v0}} دج", { v0: dz(left(sales)) })}
        </p>
        {sales.length > 0 && (
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
            {AGES.map((a) => (
              <div
                key={a}
                className={cn(
                  "border-t-2 pt-1.5",
                  a === "not_due" ? "border-success" : ages[a] ? "border-warning" : "border-border",
                )}
              >
                <dt className="text-muted-foreground">{tr(AGE_NAMES[a])}</dt>
                <dd className="font-semibold tabular-nums">
                  <bdi dir="ltr">{num(ages[a])}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <div>
        <h2 className="text-muted-foreground">{tr("عليك للموردين")}</h2>
        <p className="text-2xl font-bold tabular-nums">{tr("{{v0}} دج", { v0: dz(left(buys)) })}</p>
        {buys.some((v) => v.state === "late") && (
          <p className="mt-3 text-sm">
            {tr("منها {{v0}} دج تجاوز أجلها.", {
              v0: dz(left(buys.filter((v) => v.state === "late"))),
            })}
          </p>
        )}
      </div>
    </section>
  );
}

const FILTERS = [
  ["all", "الكل"],
  ["owed", "غير مدفوعة"],
  ["late", "متأخرة"],
  ["paid", "مدفوعة"],
  ["credit", "فواتير إنقاص"],
] as const;
type Filter = (typeof FILTERS)[number][0];
const SHOWN = 50;

export function InvoiceList({
  views,
  company,
  onEdit,
  onPay,
  onRemind,
  onCredit,
  changed,
}: {
  views: InvoiceView[];
  company: Company;
  onEdit: (v: InvoiceView) => void;
  onPay: (v: InvoiceView) => void;
  onRemind: (v: InvoiceView) => void;
  onCredit: (v: InvoiceView) => void;
  changed: () => void;
}) {
  const ownerArg = useOwnerArg();
  const removeFn = useTypedServerFn(deleteInvoice);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [removing, setRemoving] = useState<InvoiceView | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُذفت الفاتورة وقيدها المحاسبي"));
      setRemoving(null);
      changed();
    },
    onError: (e: Error) => {
      setRemoving(null);
      toast.error(tr(e.message));
    },
  });
  const fits = (v: InvoiceView, f: Filter) =>
    f === "all" ||
    (f === "owed" && v.left > 0) ||
    (f === "late" && v.state === "late") ||
    (f === "paid" && v.state === "paid" && !v.invoice.credit_of) ||
    (f === "credit" && v.invoice.credit_of !== null);
  const needle = q.trim().toLowerCase();
  const found = views.filter(
    (v) =>
      fits(v, filter) &&
      (!needle ||
        partyOf(v.invoice).toLowerCase().includes(needle) ||
        v.invoice.invoice_number.toLowerCase().includes(needle)),
  );
  const shown = all ? found : found.slice(0, SHOWN);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={tr("صفّ الفواتير")}>
          {FILTERS.filter(([id]) => id !== "credit" || views.some((v) => v.invoice.credit_of)).map(
            ([id, name]) => (
              <Button
                key={id}
                size="sm"
                variant={filter === id ? "default" : "outline"}
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
              >
                {tr(name)}
                <span className="tabular-nums">{views.filter((v) => fits(v, id)).length}</span>
              </Button>
            ),
          )}
        </div>
        <Input
          type="search"
          dir="auto"
          className="w-full sm:w-64"
          aria-label={tr("ابحث باسم أو رقم")}
          placeholder={tr("ابحث باسم أو رقم")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {found.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {views.length === 0
            ? tr("لا توجد فواتير بعد. كل فاتورة تحفظها تُسجَّل في المحاسبة وتظهر في G50 شهرها.")
            : tr("لا توجد فاتورة تطابق هذا البحث.")}
        </p>
      ) : (
        <ul className="rounded-xl border bg-card">
          {shown.map((v) => (
            <li
              key={v.invoice.id}
              className="grid gap-x-4 gap-y-2 border-t p-4 first:border-t-0 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
            >
              <div>
                <p className="font-semibold">
                  <bdi>{partyOf(v.invoice)}</bdi>
                </p>
                <p className="text-sm text-muted-foreground">
                  {v.invoice.credit_of
                    ? tr("فاتورة إنقاص")
                    : isSale(v.invoice)
                      ? tr("بيع")
                      : tr("شراء")}{" "}
                  <bdi>{v.invoice.invoice_number}</bdi>
                  {comma()}
                  <bdi>{v.invoice.invoice_date}</bdi>
                </p>
              </div>
              <div className="sm:text-end">
                <p className="font-semibold tabular-nums">{tr("{{v0}} دج", { v0: dz(v.total) })}</p>
                <StateText view={v} />
              </div>
              <div className="flex items-center gap-1 sm:justify-end">
                {!v.invoice.credit_of && (
                  <Button
                    size="sm"
                    variant={v.left > 0 ? "outline" : "ghost"}
                    onClick={() => onPay(v)}
                  >
                    <Banknote aria-hidden />
                    {v.left > 0 ? tr("سجّل دفعة") : tr("الدفعات")}
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={tr("المزيد عن {{v0}}", { v0: v.invoice.invoice_number })}
                    >
                      <MoreHorizontal aria-hidden />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => exportInvoicePdf(printOf(v, company))}>
                      <Printer aria-hidden /> {tr("اطبع أو احفظ PDF")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => exportInvoiceExcel(printOf(v, company))}>
                      <FileSpreadsheet aria-hidden /> Excel
                    </DropdownMenuItem>
                    {isSale(v.invoice) && v.state === "late" && (
                      <DropdownMenuItem onSelect={() => onRemind(v)}>
                        <Mail aria-hidden /> {tr("رسالة تذكير")}
                      </DropdownMenuItem>
                    )}
                    {!v.invoice.credit_of && v.credited < v.total && (
                      <DropdownMenuItem onSelect={() => onCredit(v)}>
                        <Undo2 aria-hidden /> {tr("فاتورة إنقاص (avoir)")}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => onEdit(v)}>
                      <Pencil aria-hidden /> {tr("عدّل")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => setRemoving(v)}
                    >
                      <Trash2 aria-hidden /> {tr("احذف")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!all && found.length > SHOWN && (
        <Button variant="outline" onClick={() => setAll(true)}>
          {tr("اعرض الباقي ({{v0}})", { v0: found.length - SHOWN })}
        </Button>
      )}

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-start">
              {tr("حذف الفاتورة {{v0}}؟", { v0: removing?.invoice.invoice_number })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start">
              {removing && removing.paid.length > 0
                ? tr("يُحذف معها قيدها المحاسبي و{{v0}} دفعة مسجلة عليها.", {
                    v0: removing.paid.length,
                  })
                : tr("يُحذف معها قيدها المحاسبي.")}{" "}
              {removing &&
                isSale(removing.invoice) &&
                tr(
                  "إذا سلّمتها للزبون فلا تحذفها: رقمها يبقى ناقصاً في التسلسل. اكتب لها فاتورة إنقاص بدل الحذف.",
                )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("أبقِها")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(removing.invoice.id);
              }}
            >
              {tr("احذف الفاتورة")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function StateText({ view: v }: { view: InvoiceView }) {
  if (v.invoice.credit_of) {
    return (
      <p className="text-sm text-muted-foreground">
        {tr("تُنقص من الفاتورة {{v0}}", { v0: v.corrects?.invoice_number ?? "—" })}
      </p>
    );
  }
  if (v.back > 0) {
    return (
      <p className="text-sm text-destructive">
        {isSale(v.invoice)
          ? tr("للزبون عندك {{v0}} دج بعد الإنقاص", { v0: dz(v.back) })
          : tr("لك عند المورّد {{v0}} دج بعد الإنقاص", { v0: dz(v.back) })}
      </p>
    );
  }
  if (v.credited > 0 && v.credited >= v.total) {
    return <p className="text-sm text-muted-foreground">{tr("أُلغيت بفاتورة إنقاص")}</p>;
  }
  const tone = { paid: "text-success", late: "text-destructive", partial: "", open: "" }[v.state];
  const text = {
    paid: tr("مدفوعة"),
    late: tr("متأخرة {{v0}} يوماً، الباقي {{v1}} دج", { v0: v.lateDays, v1: dz(v.left) }),
    partial: tr("الباقي {{v0}} دج", { v0: dz(v.left) }),
    open: v.invoice.due_date ? tr("أجلها {{v0}}", { v0: v.invoice.due_date }) : tr("لم تُدفع بعد"),
  }[v.state];
  return <p className={cn("text-sm", tone || "text-muted-foreground")}>{text}</p>;
}

function printOf(v: InvoiceView, company: Company) {
  const i = v.invoice;
  const sale = isSale(i);
  return {
    number: i.invoice_number,
    date: i.invoice_date,
    due: i.due_date,
    method: i.payment_method as PaymentMethod | null,
    company,
    sale,
    corrects: v.corrects
      ? { number: v.corrects.invoice_number, date: v.corrects.invoice_date }
      : null,
    party: sale
      ? {
          name: i.buyer_name,
          nif: i.buyer_nif,
          rc: i.buyer_rc,
          nis: i.buyer_nis,
          address: i.buyer_address,
        }
      : {
          name: i.seller_name,
          nif: i.seller_nif,
          rc: i.seller_rc,
          nis: i.seller_nis,
          address: i.seller_address,
        },
    totals: i.totals as unknown as InvoiceTotals,
  };
}
