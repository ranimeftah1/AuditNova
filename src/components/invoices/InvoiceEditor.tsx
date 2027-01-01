import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import { EntryLines } from "@/components/EntryLines";
import { Field } from "@/components/Field";
import { NumberInput } from "@/components/memo/NumberInput";
import { missingFromCard, type Company, type InvoiceForm } from "@/components/invoices/model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOwnerArg } from "@/lib/acting-client";
import { dz, num } from "@/lib/dz";
import { joinFacts } from "@/lib/format-time";
import type { PaperTotals } from "@/lib/invoice-reading";
import { upsertInvoice } from "@/lib/tax.functions";
import { calcInvoiceTotals, toPay, type InvoiceLineInput } from "@/lib/tax/calculations";
import {
  INVOICE_NATURES,
  isSaleNature,
  natureOf,
  SALE_NATURES,
  type InvoiceNature,
} from "@/lib/tax/constants";
import { isIfu } from "@/lib/tax/deadlines";
import { METHOD_NAMES, PAYMENT_METHODS, type PaymentMethod } from "@/lib/tax/invoicing";
import { buildInvoiceEntry } from "@/lib/tax/journal";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const RATES = [
  ["standard", "19%"],
  ["reduced", "9%"],
  ["exempt", "0%"],
] as const;

export const emptyLine = (rate: InvoiceLineInput["tvaRateKey"] = "standard"): InvoiceLineInput => ({
  description: "",
  quantity: 1,
  unitPrice: 0,
  tvaRateKey: rate,
});

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function InvoiceEditor({
  start,
  company,
  paper,
  close,
  saved,
}: {
  start: InvoiceForm;
  company: Company;
  /** The sums printed on the paper this form was read from. */
  paper?: PaperTotals;
  close: () => void;
  saved: () => void;
}) {
  const ownerArg = useOwnerArg();
  const saveFn = useTypedServerFn(upsertInvoice);
  const [f, setF] = useState(start);
  const [asked, setAsked] = useState(false);
  const patch = (p: Partial<InvoiceForm>) => setF((x) => ({ ...x, ...p }));
  const sale = f.invoice_type === "sale";
  // A flat-rate company does not charge TVA on what it sells.
  const noVat = sale && isIfu(company?.tax_regime);
  const lines = f.lines
    .filter((l) => l.description.trim() || l.unitPrice)
    .map((l) => (noVat ? { ...l, tvaRateKey: "exempt" as const } : l));
  const credit = Boolean(f.credit_of);
  const totals = calcInvoiceTotals(lines, {
    cash: !credit && f.payment_method === "cash",
    purchase: !sale,
    vatLost: !sale && isIfu(company?.tax_regime),
    date: f.invoice_date,
  });
  const entry = buildInvoiceEntry({
    invoice_number: f.invoice_number,
    invoice_date: f.invoice_date,
    invoice_type: f.invoice_type,
    nature: f.nature,
    counterparty: f.party_name || "—",
    totals,
    credit,
  });

  const errors = {
    number: !f.invoice_number.trim() && tr("اكتب رقم الفاتورة."),
    party: !f.party_name.trim() && (sale ? tr("اكتب اسم الزبون.") : tr("اكتب اسم المورّد.")),
    due:
      Boolean(f.due_date) &&
      f.due_date < f.invoice_date &&
      tr("أجل الدفع قبل تاريخ الفاتورة. صحّح أحدهما."),
    lines:
      (!lines.length && tr("أضف سطراً واحداً على الأقل، بوصفه وسعره.")) ||
      (lines.some((l) => !l.description.trim()) && tr("كل سطر يحتاج وصفاً.")),
  };
  const blocked = Object.values(errors).some(Boolean);
  const card = sale && !credit ? missingFromCard(company) : [];

  const save = useMutation({
    mutationFn: () => {
      const me = {
        name: company?.legal_name ?? "—",
        nif: company?.nif ?? null,
        address: company?.address ?? null,
      };
      const party = {
        name: f.party_name.trim(),
        nif: f.party_nif || null,
        address: f.party_address || null,
      };
      const [seller, buyer] = sale ? [me, party] : [party, me];
      return saveFn({
        id: f.id,
        invoice_number: f.invoice_number.trim(),
        invoice_date: f.invoice_date,
        invoice_type: f.invoice_type,
        nature: f.nature,
        due_date: f.due_date || null,
        payment_method: credit ? null : f.payment_method || null,
        credit_of: f.credit_of ?? null,
        seller_name: seller.name,
        seller_nif: seller.nif,
        seller_address: seller.address,
        seller_rc: sale ? (company?.rc ?? null) : f.party_rc || null,
        seller_nis: sale ? (company?.nis ?? null) : f.party_nis || null,
        seller_ai: sale ? (company?.ai ?? null) : null,
        buyer_name: buyer.name,
        buyer_nif: buyer.nif,
        buyer_address: buyer.address,
        buyer_rc: sale ? f.party_rc || null : (company?.rc ?? null),
        buyer_nis: sale ? f.party_nis || null : (company?.nis ?? null),
        lines,
        ...ownerArg,
      });
    },
    onSuccess: () => {
      toast.success(
        f.id ? tr("عُدّلت الفاتورة وقيدها المحاسبي") : tr("حُفظت الفاتورة وسُجّل قيدها المحاسبي"),
      );
      saved();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const setLine = (i: number, p: Partial<InvoiceLineInput>) =>
    patch({ lines: f.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!blocked) return save.mutate();
        const form = e.currentTarget as HTMLFormElement;
        requestAnimationFrame(() =>
          form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        );
      }}
      className="space-y-6 rounded-xl border bg-card p-5"
    >
      <h2 className="text-lg font-bold">
        {credit
          ? tr("فاتورة إنقاص (avoir) للفاتورة {{v0}}", { v0: f.corrects ?? "" })
          : f.id
            ? tr("تعديل الفاتورة {{v0}}", { v0: f.invoice_number })
            : tr("فاتورة جديدة")}
      </h2>
      {credit && (
        <p className="text-muted-foreground">
          {tr(
            "اترك ما أُلغي أو رُدّ فقط، بكميته وسعره. الفاتورة الأصلية تبقى كما سُلّمت، وهذه تُنقص منها.",
          )}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="type" label={tr("النوع")}>
          <Select
            disabled={credit}
            value={f.invoice_type}
            onValueChange={(v) =>
              v &&
              patch({
                invoice_type: v as InvoiceForm["invoice_type"],
                // Rent or electricity is bought, never sold, here.
                ...(v === "sale" && !isSaleNature(f.nature) ? { nature: "services" } : {}),
              })
            }
          >
            <SelectTrigger id="type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sale">{tr("بيع")}</SelectItem>
              <SelectItem value="purchase">{tr("شراء")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field id="nature" label={tr("طبيعة العملية")}>
          <Select
            value={f.nature}
            onValueChange={(v) => v && patch({ nature: v as InvoiceNature })}
          >
            <SelectTrigger id="nature">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(sale ? SALE_NATURES : INVOICE_NATURES).map((n) => {
                const { name, account } = natureOf(f.invoice_type, n);
                return (
                  <SelectItem key={n} value={n}>
                    {tr(name)} <bdi dir="ltr">({account})</bdi>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </Field>
        <Field
          id="number"
          label={tr("رقم الفاتورة")}
          error={asked && errors.number}
          help={sale && !f.id ? tr("يأتي بعد آخر رقم. الأرقام متسلسلة ولا تتكرر.") : undefined}
        >
          <Input
            id="number"
            dir="ltr"
            maxLength={50}
            aria-invalid={asked && Boolean(errors.number)}
            value={f.invoice_number}
            onChange={(e) => patch({ invoice_number: e.target.value })}
          />
        </Field>
        <Field id="date" label={tr("تاريخ الفاتورة")}>
          <Input
            id="date"
            type="date"
            value={f.invoice_date}
            onChange={(e) => e.target.value && patch({ invoice_date: e.target.value })}
          />
        </Field>
        {!credit && (
          <>
            <Field id="due" label={tr("أجل الدفع")} error={errors.due}>
              <Input
                id="due"
                type="date"
                aria-invalid={Boolean(errors.due)}
                value={f.due_date}
                onChange={(e) => patch({ due_date: e.target.value })}
              />
              <div className="mt-1 flex gap-3 text-sm">
                {[0, 30, 60].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="rounded font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => patch({ due_date: addDays(f.invoice_date, n) })}
                  >
                    {n === 0 ? tr("نفس اليوم") : tr("{{v0}} يوماً", { v0: n })}
                  </button>
                ))}
              </div>
            </Field>
            <Field
              id="method"
              label={tr("طريقة الدفع")}
              help={
                f.payment_method !== "cash"
                  ? undefined
                  : totals.vatLost && !isIfu(company?.tax_regime)
                    ? tr(
                        "فوق 1 000 000 دج نقداً، TVA لا تُخصم وتدخل في التكلفة (المادة 30). إن دُفع المبلغ في حساب المورّد فاختر «تحويل».",
                      )
                    : tr("الدفع نقداً يضيف طابع المخالصة (المادة 100 من قانون الطابع).")
              }
            >
              <Select
                value={f.payment_method}
                onValueChange={(v) => v && patch({ payment_method: v as PaymentMethod })}
              >
                <SelectTrigger id="method">
                  <SelectValue placeholder={tr("اختر")} />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {tr(METHOD_NAMES[m])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
      </div>

      <fieldset className="grid gap-4 border-t pt-5 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="sr-only">{sale ? tr("الزبون") : tr("المورّد")}</legend>
        <div className="sm:col-span-2 lg:col-span-4">
          <Field
            id="party"
            label={sale ? tr("اسم الزبون") : tr("اسم المورّد")}
            error={asked && errors.party}
          >
            <Input
              id="party"
              dir="auto"
              maxLength={200}
              aria-invalid={asked && Boolean(errors.party)}
              value={f.party_name}
              onChange={(e) => patch({ party_name: e.target.value })}
            />
          </Field>
        </div>
        <Field id="rc" label="RC">
          <Input
            id="rc"
            dir="ltr"
            maxLength={50}
            value={f.party_rc}
            onChange={(e) => patch({ party_rc: e.target.value })}
          />
        </Field>
        <Field id="nif" label="NIF">
          <Input
            id="nif"
            dir="ltr"
            maxLength={50}
            value={f.party_nif}
            onChange={(e) => patch({ party_nif: e.target.value })}
          />
        </Field>
        <Field id="nis" label="NIS">
          <Input
            id="nis"
            dir="ltr"
            maxLength={50}
            value={f.party_nis}
            onChange={(e) => patch({ party_nis: e.target.value })}
          />
        </Field>
        <Field id="address" label={sale ? tr("عنوان الزبون") : tr("عنوان المورّد")}>
          <Input
            id="address"
            dir="auto"
            maxLength={500}
            value={f.party_address}
            onChange={(e) => patch({ party_address: e.target.value })}
          />
        </Field>
        {sale && (
          <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">
            {tr(
              "إذا كان الزبون تاجراً فالقانون يطلب RC وNIS والعنوان. المستهلك العادي: الاسم والعنوان.",
            )}
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-3 border-t pt-5">
        <legend className="sr-only">{tr("السلع والخدمات")}</legend>
        {f.lines.map((l, i) => (
          <div
            key={i}
            className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_6rem_2.25rem] sm:items-end"
          >
            <Field id={`text-${i}`} label={i === 0 ? tr("الوصف") : ""} name={tr("الوصف")}>
              <Input
                id={`text-${i}`}
                dir="auto"
                aria-label={tr("الوصف، السطر {{v0}}", { v0: i + 1 })}
                aria-invalid={asked && Boolean(errors.lines) && !l.description.trim()}
                maxLength={300}
                value={l.description}
                onChange={(e) => setLine(i, { description: e.target.value })}
              />
            </Field>
            <Field id={`qty-${i}`} label={i === 0 ? tr("الكمية") : ""} name={tr("الكمية")}>
              <NumberInput
                id={`qty-${i}`}
                aria-label={tr("الكمية، السطر {{v0}}", { v0: i + 1 })}
                value={l.quantity}
                onChange={(quantity) => setLine(i, { quantity })}
              />
            </Field>
            <Field
              id={`price-${i}`}
              label={i === 0 ? tr("السعر دون رسم") : ""}
              name={tr("السعر دون رسم")}
            >
              <NumberInput
                id={`price-${i}`}
                aria-label={tr("السعر دون رسم، السطر {{v0}}", { v0: i + 1 })}
                value={l.unitPrice}
                onChange={(unitPrice) => setLine(i, { unitPrice })}
              />
            </Field>
            <Field id={`rate-${i}`} label={i === 0 ? "TVA" : ""} name="TVA">
              <Select
                disabled={noVat}
                value={noVat ? "exempt" : l.tvaRateKey}
                onValueChange={(v) =>
                  v && setLine(i, { tvaRateKey: v as InvoiceLineInput["tvaRateKey"] })
                }
              >
                <SelectTrigger id={`rate-${i}`} aria-label={tr("TVA، السطر {{v0}}", { v0: i + 1 })}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RATES.map(([v, name]) => (
                    <SelectItem key={v} value={v}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {f.lines.length > 1 ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={tr("احذف السطر {{v0}}", { v0: i + 1 })}
                onClick={() => patch({ lines: f.lines.filter((_, j) => j !== i) })}
              >
                <Trash2 aria-hidden />
              </Button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {asked && errors.lines && (
          <p role="alert" className="text-sm text-destructive">
            {errors.lines}
          </p>
        )}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            patch({ lines: [...f.lines, emptyLine(f.lines.at(-1)?.tvaRateKey ?? "standard")] })
          }
        >
          <Plus aria-hidden /> {tr("سطر آخر")}
        </Button>
        {noVat && (
          <p className="text-sm text-muted-foreground">
            {tr("نظامك جزافي: لا تُحسب TVA على مبيعاتك، وتُكتب العبارة القانونية على الفاتورة.")}
          </p>
        )}
      </fieldset>

      <div className="grid gap-6 border-t pt-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <details className="group order-last lg:order-first">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium">
            <ChevronDown
              className="h-4 w-4 transition-transform group-open:rotate-180"
              aria-hidden
            />
            {tr("القيد الذي يُسجَّل في المحاسبة عند الحفظ")}
          </summary>
          <div className="mt-3">
            <EntryLines lines={entry.lines} />
          </div>
        </details>
        <dl className="space-y-1.5 tabular-nums">
          <Sum label={tr("المجموع دون الرسم")} n={totals.totalHt} paper={paper?.ht} />
          <Sum label="TVA" n={totals.totalTva} paper={paper?.tva} />
          {(totals.stampDuty ?? 0) > 0 && (
            <Sum label={tr("طابع المخالصة")} n={totals.stampDuty ?? 0} />
          )}
          <Sum
            label={credit ? tr("المبلغ الذي يُنقَص") : tr("المبلغ الواجب دفعه")}
            n={toPay(totals)}
            paper={paper?.toPay}
            strong
          />
        </dl>
      </div>

      {card.length > 0 && (
        <p className="rounded-lg bg-warning/10 p-3 text-sm">
          {tr("ينقص فاتورتك من بطاقة المؤسسة: {{v0}}.", {
            v0: joinFacts(card.map((x) => tr(x))),
          })}{" "}
          {!ownerArg.ownerId && (
            <Link to="/dashboard/company" className="font-medium text-primary underline">
              {tr("أكمل البطاقة")}
            </Link>
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {f.id ? tr("احفظ التعديل") : tr("احفظ الفاتورة")}
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          {tr("إلغاء")}
        </Button>
      </div>
    </form>
  );
}

function Sum({
  label,
  n,
  paper,
  strong,
}: {
  label: string;
  n: number;
  paper?: number | null;
  strong?: boolean;
}) {
  const differs = typeof paper === "number" && Math.abs(paper - n) > 1;
  return (
    <div className={cn(strong && "border-t pt-2")}>
      <div className={cn("flex justify-between", strong && "text-lg font-bold")}>
        <dt>{label}</dt>
        <dd>
          <bdi dir="ltr">{num(n)}</bdi>
        </dd>
      </div>
      {differs && (
        <p className="text-end text-sm font-medium text-destructive">
          {tr("على الورقة: {{v0}}", { v0: dz(paper) })}
        </p>
      )}
      {strong && typeof paper === "number" && !differs && (
        <p className="text-end text-sm text-emerald-700 dark:text-emerald-400">
          {tr("يساوي ما على الورقة")}
        </p>
      )}
    </div>
  );
}
