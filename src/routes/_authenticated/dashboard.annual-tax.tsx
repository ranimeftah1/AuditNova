import { useState, type ReactNode } from "react";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { Lines, type SumLine } from "@/components/annual/Lines";
import { YearSelect, yearToFile } from "@/components/annual/YearSelect";
import { Field } from "@/components/Field";
import { NumberInput } from "@/components/memo/NumberInput";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { readYearResult } from "@/lib/annual.functions";
import { dz, num } from "@/lib/dz";
import { useCompany } from "@/lib/use-company";
import { buildPrintHtml, openPrintDocument } from "@/lib/export-html-pdf";
import { IBS_MINIMUM, taxableResult, yearTax } from "@/lib/tax/annual";
import type { IbsRegime } from "@/lib/tax/constants";
import { isIfu } from "@/lib/tax/deadlines";
import { companyBlock, PAPER } from "@/lib/tax/paper";
import { isTrainingMode } from "@/lib/training-mode";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/annual-tax")({
  head: () => ({
    meta: [{ title: tr("الضريبة السنوية — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: AnnualTaxPage,
});

const RATES: { value: IbsRegime; label: string }[] = [
  { value: "production", label: "19% — إنتاج السلع" },
  { value: "construction", label: "23% — البناء والأشغال العمومية والري والسياحة" },
  { value: "standard", label: "26% — الأنشطة الأخرى" },
];

function AnnualTaxPage() {
  const ownerArg = useOwnerArg();
  const owner = ownerArg.ownerId ?? "me";
  const [year, setYear] = useState(yearToFile());
  const readFn = useTypedServerFn(readYearResult);
  const { data, error } = useQuery({
    queryKey: ["scf-books", "year-result", owner, year],
    queryFn: () => readFn({ year, ...ownerArg }),
  });
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("الضريبة السنوية على الربح")}</h1>
          <p className="text-muted-foreground">
            {tr("من نتيجة محاسبتك إلى الضريبة على الربح وما بقي منها.")}
          </p>
        </div>
        <YearSelect year={year} onChange={setYear} />
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {!data && !error && <Skeleton className="h-96 w-full rounded-xl" />}
      {data &&
        (isIfu(data.tax.profile.regime) ? (
          // Taxed on turnover, not on profit: another page.
          <Navigate to="/dashboard/ifu" replace />
        ) : (
          <AnnualWork key={`${owner}-${year}`} year={year} data={data} />
        ))}
    </div>
  );
}

function AnnualWork({
  year,
  data,
}: {
  year: number;
  data: Awaited<ReturnType<typeof readYearResult>>;
}) {
  const ownerArg = useOwnerArg();
  const company = useCompany();
  const person = data.tax.profile.form === "person";
  const [result, setResult] = useState(Math.abs(data.result));
  const [isLoss, setIsLoss] = useState(data.result < 0);
  const [added, setAdded] = useState(0);
  const [deducted, setDeducted] = useState(0);
  const [losses, setLosses] = useState(0);
  const [regime, setRegime] = useState<IbsRegime>("standard");
  const [advances, setAdvances] = useState(0);

  const fiscal = taxableResult({ result: isLoss ? -result : result, added, deducted, losses });
  const tax = yearTax({ taxable: fiscal.taxable, person, regime, advances });
  const name = person ? "IRG" : "IBS";
  const lines: (SumLine & { fr: string })[] = [
    {
      label: tr("نتيجة المحاسبة قبل الضريبة"),
      fr: "Résultat comptable avant impôt",
      amount: isLoss ? -result : result,
    },
    { label: tr("أعباء غير مقبولة، تُضاف"), fr: "Réintégrations", amount: added },
    { label: tr("إيرادات معفاة، تُخصم"), fr: "Déductions", amount: -deducted },
    {
      label: tr("خسائر سابقة مستعملة"),
      fr: "Déficits antérieurs imputés",
      amount: -fiscal.lossesUsed,
    },
    {
      label: tr("الربح الخاضع للضريبة"),
      fr: "Bénéfice imposable",
      amount: fiscal.taxable,
      strong: true,
    },
    {
      label: tr("{{v0}} السنة", { v0: name }),
      fr: `${name} de l'exercice`,
      amount: tax.tax,
      strong: true,
      note: tax.atMinimum
        ? tr("الحد الأدنى: {{v0}} دج، ولو في سنة خسارة", { v0: dz(IBS_MINIMUM) })
        : undefined,
    },
    { label: tr("التسبيقات المدفوعة"), fr: "Acomptes versés", amount: -advances },
  ];
  const shown = lines.filter((l, i) => l.amount !== 0 || i === 0 || l.strong);

  const print = () => {
    const row = (l: { fr: string; label: string; amount: number }, due = false) =>
      `<tr${due ? ' class="due"' : ""}><td>${l.fr} – ${l.label}</td><td class="n">${num(l.amount)}${due ? " DA" : ""}</td></tr>`;
    openPrintDocument(
      buildPrintHtml({
        title: `Bilan fiscal ${year}`,
        lang: "fr",
        dir: "ltr",
        extraStyles: PAPER,
        training: isTrainingMode(),
        body: `<div class="paper">
          <div class="top"><div><h1>Résultat fiscal ${year}</h1>
          <div>Feuille de préparation, et non la déclaration officielle.</div></div></div>
          <div class="box" style="margin:16px 0">${companyBlock(company)}</div>
          <table class="sum">${shown.map((l) => row(l)).join("")}
          ${row({ fr: tax.balance >= 0 ? "Solde à payer" : "Trop versé", label: tax.balance >= 0 ? tr("الباقي") : tr("مدفوع زيادة"), amount: Math.abs(tax.balance) }, true)}</table>
        </div>`,
      }),
    );
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-6">
        <Part title={tr("1. النتيجة")}>
          <Field
            id="result"
            label={
              isLoss
                ? tr("خسارة سنة {{v0}} (دج)", { v0: year })
                : tr("ربح سنة {{v0}} قبل الضريبة (دج)", { v0: year })
            }
            help={
              data.hasBooks
                ? tr("من قيودك في المحاسبة: {{v0}} دج. صحّحه إن أكمل محاسبك أعمال نهاية السنة.", {
                    v0: dz(data.result),
                  })
                : tr("لا قيود في هذه السنة. اكتب النتيجة من ميزانيتك.")
            }
          >
            <NumberInput id="result" value={result} onChange={setResult} />
          </Field>
          <Field id="sign" label={tr("النتيجة")}>
            <Select
              value={isLoss ? "loss" : "profit"}
              onValueChange={(v) => v && setIsLoss(v === "loss")}
            >
              <SelectTrigger id="sign">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="profit">{tr("ربح")}</SelectItem>
                <SelectItem value="loss">{tr("خسارة")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {data.pendingPurchases > 0 && (
            <p className="rounded-lg bg-warning/10 p-3 text-sm sm:col-span-2">
              {tr(
                "مشتريات بقيمة {{v0}} دج لم تدخل في التكلفة بعد. أقفل شهر ديسمبر مع قيمة المخزون أولاً.",
                {
                  v0: dz(data.pendingPurchases),
                },
              )}{" "}
              <Link to="/dashboard/scf" className="font-medium text-primary underline">
                {tr("افتح المحاسبة")}
              </Link>
            </p>
          )}
          {data.pendingWear > 0 && (
            <p className="rounded-lg bg-warning/10 p-3 text-sm sm:col-span-2">
              {tr(
                "اهتلاك السنة {{v0}} دج لم يُكتب في المحاسبة بعد، فالنتيجة أكبر من حقيقتها. اكتبه من «التثبيتات».",
                { v0: dz(data.pendingWear) },
              )}{" "}
              <Link to="/dashboard/scf" className="font-medium text-primary underline">
                {tr("افتح المحاسبة")}
              </Link>
            </p>
          )}
        </Part>
        <Part title={tr("2. ما يغيّره قانون الضرائب")}>
          <Field
            id="added"
            label={tr("أعباء غير مقبولة (دج)")}
            help={tr("مثل الغرامات، والمصاريف الشخصية، والأعباء دون وثيقة.")}
          >
            <NumberInput id="added" value={added} onChange={setAdded} />
          </Field>
          <Field
            id="deducted"
            label={tr("إيرادات معفاة (دج)")}
            help={tr("مثل أرباح خضعت للضريبة من قبل، أو نشاط معفى.")}
          >
            <NumberInput id="deducted" value={deducted} onChange={setDeducted} />
          </Field>
          <Field
            id="losses"
            label={tr("خسائر السنوات السابقة (دج)")}
            help={tr("تُستعمل خلال 4 سنوات بعد سنة الخسارة (CIDTA 147).")}
          >
            <NumberInput id="losses" value={losses} onChange={setLosses} />
          </Field>
        </Part>
        <Part title={tr("3. الضريبة")}>
          {person ? (
            <p className="sm:col-span-2">
              {tr(
                "الشخص الطبيعي يدفع IRG بالسلم السنوي على كل دخله. الحساب هنا على هذا الربح وحده.",
              )}
            </p>
          ) : (
            <Field id="rate" label={tr("نسبة IBS")}>
              <Select value={regime} onValueChange={(v) => v && setRegime(v as IbsRegime)}>
                <SelectTrigger id="rate">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RATES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {tr(r.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
          <Field id="advances" label={tr("التسبيقات المدفوعة خلال السنة (دج)")}>
            <NumberInput id="advances" value={advances} onChange={setAdvances} />
          </Field>
        </Part>
      </div>

      <section
        aria-label={tr("الحساب")}
        className="space-y-4 rounded-xl border bg-card p-5 lg:sticky lg:top-20"
      >
        <Lines lines={shown} />
        <div className="rounded-lg bg-primary/10 p-4">
          <p>
            {tax.balance >= 0
              ? tr("يبقى أن تدفع، قبل 20 ماي {{v0}}", { v0: year + 1 })
              : tr("دفعت زيادة، تُخصم من التسبيقات القادمة")}
          </p>
          <p className="text-2xl font-bold tabular-nums">
            {tr("{{v0}} دج", { v0: dz(Math.abs(tax.balance)) })}
          </p>
        </div>
        <p className="text-sm">
          {person
            ? tr("كل تسبيق في {{v0}}: {{v1}} دج، قبل 20 مارس و20 جوان.", {
                v0: year + 1,
                v1: dz(tax.nextAdvance),
              })
            : tr(
                "كل تسبيق على أساس هذه السنة: {{v0}} دج، قبل 20 جوان و20 نوفمبر {{v1}}، ثم 20 مارس {{v2}}.",
                {
                  v0: dz(tax.nextAdvance),
                  v1: year + 1,
                  v2: year + 2,
                },
              )}
        </p>
        {fiscal.toCarry > 0 && (
          <p className="text-sm">
            {tr("خسائر تنتظر أرباحاً قادمة: {{v0}} دج.", { v0: dz(fiscal.toCarry) })}
          </p>
        )}
        <Button variant="outline" onClick={print}>
          <Printer aria-hidden /> {tr("اطبع ورقة التحضير")}
        </Button>
        <p className="text-sm text-muted-foreground">
          {tr("تساعدك هذه الورقة على ملء التصريح السنوي قبل 30 أفريل، ويراجعها محاسبك.")}
        </p>
      </section>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-t pt-5">
      <legend className="float-start mb-4 w-full text-lg font-semibold">{title}</legend>
      <div className="grid w-full gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}
