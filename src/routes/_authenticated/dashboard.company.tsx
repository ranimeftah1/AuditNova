import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Field } from "@/components/Field";
import { missingFromCard, type Company } from "@/components/invoices/model";
import { NumberInput } from "@/components/memo/NumberInput";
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
import { Textarea } from "@/components/ui/textarea";
import { WilayaSelect } from "@/components/WilayaSelect";
import { getCompany, upsertCompany } from "@/lib/enterprise.functions";
import {
  FORM_NAMES,
  isIfu,
  LEGAL_FORMS,
  REGIME_HELP,
  REGIME_NAMES,
  TAX_REGIMES,
  type LegalForm,
  type TaxRegime,
} from "@/lib/tax/deadlines";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { joinFacts } from "@/lib/format-time";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/company")({
  head: () => ({
    meta: [{ title: tr("بطاقة المؤسسة — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: CompanyPage,
});

const TEXTS = [
  "legal_name",
  "trade_name",
  "activity",
  "rc",
  "nif",
  "nis",
  "ai",
  "address",
  "contact_phone",
  "contact_email",
  "website",
  "sector",
  "stage",
  "description",
] as const;
type TextKey = (typeof TEXTS)[number];
type Card = Record<TextKey, string> & {
  legal_form: LegalForm | null;
  tax_regime: TaxRegime | null;
  capital_dzd: number;
  employees_count: number;
  founded_year: number;
  wilaya_code: number | null;
};

const cardOf = (co: Company): Card => ({
  ...(Object.fromEntries(TEXTS.map((k) => [k, co?.[k] ?? ""])) as Record<TextKey, string>),
  legal_form: (co?.legal_form as LegalForm | null) ?? null,
  tax_regime: (co?.tax_regime as TaxRegime | null) ?? null,
  capital_dzd: Number(co?.capital_dzd ?? 0),
  employees_count: co?.employees_count ?? 0,
  founded_year: co?.founded_year ?? 0,
  wilaya_code: co?.wilaya_code ?? null,
});

function CompanyPage() {
  const qc = useQueryClient();
  const get = useTypedServerFn(getCompany);
  const save = useTypedServerFn(upsertCompany);
  const { data, error } = useQuery({ queryKey: ["company", "me"], queryFn: () => get({}) });
  const [card, setCard] = useState<Card | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    if (data) setCard((c) => c ?? cardOf(data.company));
  }, [data]);

  const mut = useMutation({
    mutationFn: (c: Card) =>
      save({
        ...Object.fromEntries(TEXTS.map((k) => [k, c[k].trim() || null])),
        legal_name: c.legal_name.trim(),
        legal_form: c.legal_form,
        tax_regime: c.tax_regime,
        capital_dzd: c.legal_form === "person" ? null : c.capital_dzd || null,
        employees_count: c.employees_count,
        founded_year: c.founded_year || null,
        wilaya_code: c.wilaya_code,
      } as never),
    onSuccess: () => {
      toast.success(tr("حُفظت البطاقة"));
      for (const key of ["company", "deadlines", "dashboard-stats", "sme-stats"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  if (error) {
    return (
      <p role="alert" className="p-6 text-destructive">
        {tr((error as Error).message)}
      </p>
    );
  }
  if (!card) return <Skeleton className="m-6 h-96 rounded-xl" />;

  const patch = (p: Partial<Card>) => setCard((c) => (c ? { ...c, ...p } : c));
  const text = (id: TextKey, extra: React.ComponentProps<typeof Input> = {}) => (
    <Input
      id={id}
      dir="auto"
      maxLength={200}
      {...extra}
      value={card[id]}
      onChange={(e) => patch({ [id]: e.target.value })}
    />
  );
  const noName = asked && !card.legal_name.trim() && tr("اكتب الاسم كما هو في السجل التجاري.");
  const missing = missingFromCard({ ...card } as unknown as Company);
  const company = card.legal_form !== null && card.legal_form !== "person";
  // The flat rate is for natural persons (CIDTA 282 ter): said here, never blocked.
  const wrongRegime = company && isIfu(card.tax_regime);

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!card.legal_name.trim()) return document.getElementById("legal_name")?.focus();
        mut.mutate(card);
      }}
      className="mx-auto max-w-4xl space-y-8 p-4 md:p-6"
    >
      <div>
        <h1 className="text-2xl font-bold">{tr("بطاقة المؤسسة")}</h1>
        <p className="text-muted-foreground">
          {tr("تُكتب مرة واحدة: تملأ فواتيرك وتصاريحك، وتحدّد آجالك الجبائية.")}
        </p>
      </div>

      <Group title={tr("الهوية")}>
        <Field
          id="legal_name"
          label={tr("الاسم القانوني")}
          error={noName}
          className="sm:col-span-2"
        >
          {text("legal_name", { "aria-invalid": Boolean(noName) })}
        </Field>
        <Field id="legal_form" label={tr("الشكل القانوني")}>
          <Select
            value={card.legal_form ?? ""}
            onValueChange={(v) => v && patch({ legal_form: v as LegalForm })}
          >
            <SelectTrigger id="legal_form">
              <SelectValue placeholder={tr("اختر")} />
            </SelectTrigger>
            <SelectContent>
              {LEGAL_FORMS.map((f) => (
                <SelectItem key={f} value={f}>
                  {tr(FORM_NAMES[f])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {company && (
          <Field id="capital" label={tr("رأس المال (دج)")} help={tr("يُكتب على فواتير الشركات.")}>
            <NumberInput
              id="capital"
              value={card.capital_dzd}
              onChange={(capital_dzd) => patch({ capital_dzd })}
            />
          </Field>
        )}
        <Field id="activity" label={tr("طبيعة النشاط")}>
          {text("activity")}
        </Field>
        <Field id="trade_name" label={tr("الاسم التجاري (اختياري)")}>
          {text("trade_name")}
        </Field>
      </Group>

      <Group title={tr("الضرائب والعمال")}>
        <Field
          id="tax_regime"
          label={tr("النظام الجبائي")}
          error={
            wrongRegime &&
            tr("هذا النظام للأشخاص الطبيعيين. الشركات تخضع للنظام الحقيقي، فتأكد من محاسبك.")
          }
          help={
            card.tax_regime
              ? tr(REGIME_HELP[card.tax_regime])
              : tr("مكتوب في وثائقك الجبائية. منه نحسب تصاريحك وآجالها.")
          }
        >
          <Select
            value={card.tax_regime ?? ""}
            onValueChange={(v) => v && patch({ tax_regime: v as TaxRegime })}
          >
            <SelectTrigger id="tax_regime">
              <SelectValue placeholder={tr("اختر")} />
            </SelectTrigger>
            <SelectContent>
              {TAX_REGIMES.map((r) => (
                <SelectItem key={r} value={r}>
                  {tr(REGIME_NAMES[r])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field
          id="employees"
          label={tr("عدد العمال المصرّح بهم")}
          help={tr("من 10 عمال فأكثر، اشتراكات CNAS شهرية. وأقل من ذلك، كل ثلاثة أشهر.")}
        >
          <NumberInput
            id="employees"
            max={1_000_000}
            value={card.employees_count}
            onChange={(n) => patch({ employees_count: Math.round(n) })}
          />
        </Field>
      </Group>

      <Group title={tr("الأرقام الرسمية")}>
        <Field id="rc" label={tr("السجل التجاري (RC)")}>
          {text("rc", { dir: "ltr", maxLength: 50 })}
        </Field>
        <Field id="nif" label={tr("رقم التعريف الجبائي (NIF)")}>
          {text("nif", { dir: "ltr", maxLength: 50 })}
        </Field>
        <Field id="nis" label={tr("رقم التعريف الإحصائي (NIS)")}>
          {text("nis", { dir: "ltr", maxLength: 50 })}
        </Field>
        <Field id="ai" label={tr("رقم المادة الجبائية (AI)")}>
          {text("ai", { dir: "ltr", maxLength: 50 })}
        </Field>
      </Group>

      <Group title={tr("العنوان والاتصال")}>
        <Field id="address" label={tr("عنوان المؤسسة")} className="sm:col-span-2">
          {text("address", { maxLength: 500 })}
        </Field>
        <Field id="wilaya" label={tr("الولاية")}>
          <WilayaSelect
            id="wilaya"
            value={card.wilaya_code}
            onChange={(wilaya_code) => patch({ wilaya_code })}
          />
        </Field>
        <Field id="contact_phone" label={tr("الهاتف")}>
          {text("contact_phone", { type: "tel", dir: "ltr", maxLength: 50 })}
        </Field>
        <Field id="contact_email" label={tr("البريد الإلكتروني")}>
          {text("contact_email", { type: "email", dir: "ltr" })}
        </Field>
        <Field id="website" label={tr("الموقع الإلكتروني (اختياري)")}>
          {text("website", { dir: "ltr" })}
        </Field>
      </Group>

      <Group title={tr("عن المؤسسة")}>
        <Field id="sector" label={tr("القطاع")}>
          {text("sector", { maxLength: 100 })}
        </Field>
        <Field id="stage" label={tr("المرحلة")} help={tr("مثال: انطلاق، نمو، توسّع.")}>
          {text("stage", { maxLength: 50 })}
        </Field>
        <Field id="founded" label={tr("سنة التأسيس")}>
          <Input
            id="founded"
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            value={card.founded_year || ""}
            onChange={(e) => patch({ founded_year: Number(e.target.value) })}
          />
        </Field>
        <Field id="description" label={tr("وصف قصير")} className="sm:col-span-2">
          <Textarea
            id="description"
            dir="auto"
            rows={4}
            maxLength={2000}
            value={card.description}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </Field>
      </Group>

      {missing.length > 0 && (
        <p className="rounded-lg bg-warning/10 p-3 text-sm">
          {tr("لتكون فواتيرك كاملة حسب المرسوم التنفيذي 05-468 ينقص: {{v0}}.", {
            v0: joinFacts(missing.map((m) => tr(m))),
          })}
        </p>
      )}
      <Button type="submit" disabled={mut.isPending}>
        {mut.isPending && <Loader2 className="animate-spin" aria-hidden />}
        {tr("احفظ البطاقة")}
      </Button>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t pt-5">
      <legend className="float-start mb-4 w-full text-lg font-semibold">{title}</legend>
      <div className="grid w-full gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
