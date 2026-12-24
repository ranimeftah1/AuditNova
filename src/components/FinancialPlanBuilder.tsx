import { useId } from "react";
import { useTranslation } from "react-i18next";
import { RowTable } from "@/components/memo/RowTable";
import { NumberInput } from "@/components/memo/NumberInput";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  computeFinancialPlan,
  formatDzd,
  pct,
  uid,
  type FinancialPlanInput,
  type FinancialPlanReport,
  type YearMetrics,
} from "@/lib/financial-plan";
import { planProgress } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { currentLang, tr } from "@/lib/tr";

type Years = [number, number, number, number, number];
const NO_YEARS = (): Years => [0, 0, 0, 0, 0];
const units = (n: number) => Math.round(n).toLocaleString("fr-FR");
const yearName = (i: number) => tr("السنة {{v0}}", { v0: i + 1 });

/** 12 400 000 becomes "12,4 M" on the bars; the table underneath has the exact amounts. */
function short(n: number) {
  const abs = Math.abs(n);
  const [size, letter] = abs >= 1e9 ? [1e9, "Md"] : abs >= 1e6 ? [1e6, "M"] : [1e3, "K"];
  return `${(n / size).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${letter}`;
}

function Figure({ name, value, note }: { name: string; value: string; note?: string }) {
  return (
    <div className="space-y-0.5 rounded-xl bg-muted/60 p-3">
      <dt className="text-sm text-muted-foreground">{name}</dt>
      <dd className="text-lg font-bold">{value}</dd>
      {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
    </div>
  );
}

/** Sold quantity against the quantity that pays every cost. */
function BreakEven({ be }: { be: FinancialPlanReport["breakEven"] }) {
  const { breakEvenQuantity: need, expectedQuantity: sold, profitMarginPerUnit: margin } = be;
  if (!be.annualRevenue || !be.totalFixedCost) {
    return (
      <p className="text-sm text-muted-foreground">
        {tr("أدخل التكاليف وسعر البيع والكمية لترى نقطة التعادل.")}
      </p>
    );
  }
  if (margin <= 0) {
    return (
      <p className="font-semibold">
        {tr(
          "سعر البيع لا يغطي تكلفة الوحدة: كل وحدة تباع تزيد الخسارة. ارفع السعر أو خفّض التكلفة.",
        )}
      </p>
    );
  }
  const full = Math.max(need, sold) * 1.08;
  const month = Math.ceil((need / sold) * 12);
  return (
    <div className="space-y-3">
      <p className="text-lg font-bold">
        {sold >= need
          ? tr("المشروع يبدأ الربح بعد {{v0}} وحدة، أي حوالي الشهر {{v1}} من السنة.", {
              v0: units(need),
              v1: Math.max(1, month),
            })
          : tr("تنقص {{v0}} وحدة في السنة لتغطية كل التكاليف.", { v0: units(need - sold) })}
      </p>
      <div className="pt-6">
        <div className="relative h-6 rounded bg-muted">
          <div
            className="h-full rounded bg-primary"
            style={{ width: `${(sold / full) * 100}%` }}
            title={tr("الكمية المتوقعة: {{v0}}", { v0: units(sold) })}
          />
          <div
            className="absolute -bottom-1.5 -top-1.5 w-0.5 bg-foreground"
            style={{ insetInlineStart: `${(need / full) * 100}%` }}
          >
            <span
              className={cn(
                "absolute bottom-full mb-0.5 whitespace-nowrap text-xs font-semibold",
                need / full > 0.5 ? "end-0" : "start-0",
              )}
            >
              {tr("التعادل {{v0}}", { v0: units(need) })}
            </span>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr("الكمية المتوقعة: {{v0}}", { v0: units(sold) })}
        </p>
      </div>
    </div>
  );
}

/** Turnover and result of each year, on one scale that goes below zero when it must. */
function FiveYears({ years }: { years: YearMetrics[] }) {
  const title = useId();
  const top = Math.max(1, ...years.flatMap((y) => [y.revenue, y.netResult]));
  const bottom = Math.min(0, ...years.map((y) => y.netResult));
  const span = top - bottom;
  const zero = (-bottom / span) * 100;
  const bar = (value: number) => ({
    height: `${(Math.abs(value) / span) * 100}%`,
    bottom: `${value >= 0 ? zero : zero - (Math.abs(value) / span) * 100}%`,
  });
  return (
    <figure aria-labelledby={title} className="space-y-3">
      <figcaption id={title} className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> {tr("رقم الأعمال")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#b97a00] dark:bg-[#c98500]" />
          {tr("النتيجة قبل الضريبة")}
        </span>
      </figcaption>
      <div className="grid grid-cols-5 gap-2 sm:gap-5">
        {years.map((y, i) => (
          <div
            key={i}
            tabIndex={0}
            aria-label={`${yearName(i)}: ${tr("رقم الأعمال")} ${formatDzd(y.revenue)}, ${tr("النتيجة قبل الضريبة")} ${formatDzd(y.netResult)}`}
            className="group relative rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="relative mt-6 h-44">
              <span
                className="absolute inset-x-0 h-px bg-foreground/30"
                style={{ bottom: `${zero}%` }}
                aria-hidden
              />
              <div className="absolute inset-0 mx-auto flex max-w-16 gap-0.5">
                <span className="relative flex-1">
                  <span
                    className="absolute inset-x-0 rounded-t bg-primary transition-[height]"
                    style={bar(y.revenue)}
                  />
                </span>
                <span className="relative flex-1">
                  <span
                    className={cn(
                      "absolute inset-x-0 bg-[#b97a00] transition-[height] dark:bg-[#c98500]",
                      y.netResult >= 0 ? "rounded-t" : "rounded-b",
                    )}
                    style={bar(y.netResult)}
                  />
                </span>
              </div>
              <div
                role="presentation"
                className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block"
              >
                <p>
                  {tr("رقم الأعمال")} <strong>{formatDzd(y.revenue)}</strong>
                </p>
                <p>
                  {tr("النتيجة قبل الضريبة")} <strong>{formatDzd(y.netResult)}</strong>
                </p>
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-muted-foreground">{yearName(i)}</p>
            <p className="text-center text-xs font-semibold tabular-nums" dir="ltr">
              {short(y.netResult)}
            </p>
          </div>
        ))}
      </div>
    </figure>
  );
}

const RESULT_ROWS: { key: string; of: (y: YearMetrics) => number; strong?: boolean }[] = [
  { key: "revenue", of: (y) => y.revenue },
  { key: "direct", of: (y) => -y.directPurchases },
  { key: "gross", of: (y) => y.grossMargin, strong: true },
  { key: "external", of: (y) => -y.externalCharges },
  { key: "payroll", of: (y) => -y.payroll },
  { key: "ebitda", of: (y) => y.ebitda, strong: true },
  { key: "depreciation", of: (y) => -y.depreciation },
  { key: "net", of: (y) => y.netResult, strong: true },
];

function Results({ report }: { report: FinancialPlanReport }) {
  const { t } = useTranslation();
  const { years } = report;
  if (years.every((y) => !y.revenue && !y.externalCharges && !y.payroll)) {
    return (
      <p className="text-sm text-muted-foreground">
        {tr("تظهر نتائج السنوات الخمس هنا بعد إدخال الإيرادات والمصاريف.")}
      </p>
    );
  }
  return (
    <div className="space-y-6">
      <FiveYears years={years} />
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b text-xs text-muted-foreground">
              <th className="py-2 text-start font-semibold">{t("financialPlan.pl.line")}</th>
              {years.map((_, i) => (
                <th key={i} className="py-2 text-end font-semibold">
                  {yearName(i)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {RESULT_ROWS.map((row) => (
              <tr key={row.key} className={cn("border-b", row.strong && "bg-muted/50 font-bold")}>
                <th scope="row" className="py-2 pe-2 text-start font-[inherit]">
                  {t(`financialPlan.pl.${row.key}`)}
                </th>
                {years.map((y, i) => (
                  <td key={i} className="py-2 text-end tabular-nums">
                    {formatDzd(row.of(y))}
                  </td>
                ))}
              </tr>
            ))}
            {(["grossRate", "ebitdaRate"] as const).map((key) => (
              <tr key={key} className="border-b text-muted-foreground">
                <th scope="row" className="py-2 text-start font-normal">
                  {t(`financialPlan.pl.${key}`)}
                </th>
                {years.map((y, i) => (
                  <td key={i} className="py-2 text-end tabular-nums">
                    {pct(key === "grossRate" ? y.grossMarginRate : y.ebitdaRate)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-muted-foreground">
        {tr("النتائج قبل الضريبة على الأرباح. الأجور تشمل 26% اشتراكات صاحب العمل.")}
      </p>
    </div>
  );
}

/** The financial plan over five years: seven steps, with the figures always in view. */
export function FinancialPlanBuilder({
  plan,
  onChange,
}: {
  plan: FinancialPlanInput;
  onChange: (plan: FinancialPlanInput) => void;
}) {
  const { t } = useTranslation();
  const report = computeFinancialPlan(plan);
  const set = (patch: Partial<FinancialPlanInput>) => onChange({ ...plan, ...patch });
  const { parts } = planProgress(plan);
  const [first] = report.years;
  const steps = [
    { id: "revenue", done: parts[0] },
    { id: "direct", done: parts[1] },
    { id: "payroll", done: parts[2] },
    { id: "external", done: parts[3] },
    { id: "investment", done: parts[4] },
    { id: "breakEven", done: parts[5] },
    { id: "pl", done: false },
  ];
  const price = { kind: "number" as const, label: tr("سعر الوحدة (دج)") };
  const years = { kind: "years" as const };
  const panel = "mt-4 space-y-4 rounded-2xl border bg-card p-4";
  const intro = (text: string) => <p className="text-sm text-muted-foreground">{text}</p>;

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Figure name={tr("رقم أعمال السنة الأولى")} value={formatDzd(first.revenue)} />
        <Figure
          name={tr("نتيجة السنة الأولى")}
          value={formatDzd(first.netResult)}
          note={tr("قبل الضريبة")}
        />
        <Figure name={tr("الاستثمار في خمس سنوات")} value={formatDzd(report.totalInvestment)} />
        <Figure
          name={tr("التمويل المطلوب للسنة الأولى")}
          value={formatDzd(report.fundingNeedY1)}
          note={tr("الاستثمار والأجور والمصاريف الخارجية")}
        />
      </dl>
      <Tabs defaultValue="revenue" dir={currentLang() === "ar" ? "rtl" : "ltr"}>
        <TabsList className="relative flex h-auto w-full justify-start gap-1 overflow-x-auto p-1 [scrollbar-width:none]">
          {steps.map((s) => (
            <TabsTrigger key={s.id} value={s.id} className="shrink-0 gap-1.5 py-1.5 lg:flex-1">
              <span
                aria-hidden
                className={cn(
                  "h-2 w-2 rounded-full",
                  s.done ? "bg-success" : "bg-muted-foreground/30",
                  s.id === "pl" && "hidden",
                )}
              />
              {t(`financialPlan.tabs.${s.id}`)}
              {s.done && <span className="sr-only">{tr("مكتمل")}</span>}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="revenue" className={panel}>
          {intro(tr("ماذا تبيع، بكم، وكم وحدة في كل سنة؟"))}
          <RowTable
            title={t("financialPlan.tabs.revenue")}
            rows={plan.products}
            columns={[
              { kind: "text", key: "designation", label: tr("المنتج أو الخدمة") },
              { ...price, key: "unitPrice" },
              { ...years, key: "quantities" },
            ]}
            blank={() => ({ id: uid(), designation: "", quantities: NO_YEARS(), unitPrice: 0 })}
            onChange={(products) => set({ products })}
            addLabel={tr("أضف منتجاً")}
            footer={
              <p className="text-sm text-muted-foreground">
                {tr("تحت كل سنة: عدد الوحدات المباعة.")}
              </p>
            }
          />
        </TabsContent>

        <TabsContent value="direct" className={panel}>
          {intro(tr("المواد الأولية والسلع التي تشتريها لتبيع. تحت كل سنة: الكمية المشتراة."))}
          <RowTable
            title={t("financialPlan.tabs.direct")}
            rows={plan.directCosts}
            columns={[
              { kind: "text", key: "designation", label: t("financialPlan.designation") },
              { ...price, key: "unitCost" },
              { ...years, key: "quantities" },
            ]}
            blank={() => ({ id: uid(), designation: "", quantities: NO_YEARS(), unitCost: 0 })}
            onChange={(directCosts) => set({ directCosts })}
            addLabel={tr("أضف مادة أو سلعة")}
          />
        </TabsContent>

        <TabsContent value="payroll" className={panel}>
          {intro(tr("تحت كل سنة: عدد العمال في هذه الوظيفة. نضيف 26% اشتراكات صاحب العمل."))}
          <RowTable
            title={t("financialPlan.tabs.payroll")}
            rows={plan.payroll}
            columns={[
              { kind: "text", key: "role", label: tr("الوظيفة") },
              { kind: "number", key: "baseSalaryMonthly", label: tr("الأجر الشهري (دج)") },
              { ...years, key: "etp" },
            ]}
            blank={() => ({ id: uid(), role: "", baseSalaryMonthly: 0, etp: NO_YEARS() })}
            onChange={(payroll) => set({ payroll })}
            addLabel={tr("أضف وظيفة")}
          />
        </TabsContent>

        <TabsContent value="external" className={panel}>
          {intro(tr("الكراء، الكهرباء، التأمين، الإشهار… بالدينار في السنة."))}
          <RowTable
            title={t("financialPlan.tabs.external")}
            rows={plan.externalCharges}
            columns={[
              { kind: "text", key: "label", label: tr("البند") },
              { ...years, key: "amounts" },
            ]}
            blank={() => ({ id: uid(), label: "", amounts: NO_YEARS() })}
            onChange={(externalCharges) => set({ externalCharges })}
            addLabel={tr("أضف مصروفاً")}
          />
        </TabsContent>

        <TabsContent value="investment" className={panel}>
          {intro(tr("المعدات والتهيئة، بالدينار في السنة التي تشتريها فيها."))}
          <RowTable
            title={t("financialPlan.tabs.investment")}
            rows={plan.investments}
            columns={[
              { kind: "text", key: "designation", label: t("financialPlan.designation") },
              { ...years, key: "amounts" },
            ]}
            blank={() => ({
              id: uid(),
              designation: "",
              functionality: "",
              unitPrice: 0,
              amounts: NO_YEARS(),
            })}
            onChange={(investments) => set({ investments })}
            addLabel={tr("أضف استثماراً")}
            footer={
              <label className="flex items-center gap-2 text-sm">
                {t("financialPlan.depreciationYears")}
                <NumberInput
                  className="w-16"
                  value={plan.depreciationYears}
                  max={20}
                  onChange={(n) => set({ depreciationYears: Math.max(1, Math.round(n)) })}
                />
              </label>
            }
          />
        </TabsContent>

        <TabsContent value="breakEven" className={panel}>
          <BreakEven be={report.breakEven} />
          <div className="grid gap-6 border-t pt-4 lg:grid-cols-2">
            <section className="space-y-3">
              <h3 className="font-bold">{tr("تكلفة الوحدة الواحدة")}</h3>
              <RowTable
                title={tr("تكلفة الوحدة الواحدة")}
                rows={plan.variableCosts}
                columns={[
                  { kind: "text", key: "label", label: tr("البند") },
                  { kind: "number", key: "unitCost", label: tr("المبلغ (دج)") },
                ]}
                blank={() => ({ id: uid(), label: "", unitCost: 0 })}
                onChange={(variableCosts) => set({ variableCosts })}
                addLabel={tr("أضف بنداً")}
              />
              <div className="grid grid-cols-2 gap-3 border-t pt-3">
                <label className="space-y-1 text-sm">
                  <span className="block">{t("financialPlan.be.sellingPrice")}</span>
                  <NumberInput
                    value={plan.sellingPrice}
                    onChange={(sellingPrice) => set({ sellingPrice })}
                  />
                </label>
                <label className="space-y-1 text-sm">
                  <span className="block">{t("financialPlan.be.expectedQty")}</span>
                  <NumberInput
                    value={plan.expectedAnnualQty}
                    onChange={(expectedAnnualQty) => set({ expectedAnnualQty })}
                  />
                </label>
              </div>
            </section>
            <section className="space-y-3">
              <h3 className="font-bold">{tr("تكاليف ثابتة أخرى في السنة")}</h3>
              {intro(
                tr(
                  "الأجور والمصاريف الخارجية للسنة الأولى محسوبة من قبل ({{v0}}). لا تكتبها هنا مرة ثانية.",
                  {
                    v0: formatDzd(report.totalPayrollY1 + report.totalExternalY1),
                  },
                ),
              )}
              <RowTable
                title={tr("تكاليف ثابتة أخرى في السنة")}
                rows={plan.fixedCosts}
                columns={[
                  { kind: "text", key: "label", label: tr("البند") },
                  { kind: "number", key: "annualAmount", label: tr("المبلغ (دج)") },
                ]}
                blank={() => ({ id: uid(), label: "", annualAmount: 0 })}
                onChange={(fixedCosts) => set({ fixedCosts })}
                addLabel={tr("أضف بنداً")}
              />
            </section>
          </div>
        </TabsContent>

        <TabsContent value="pl" className={panel}>
          <Results report={report} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
