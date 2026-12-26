import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { Lines } from "@/components/annual/Lines";
import { thisYear, YearSelect } from "@/components/annual/YearSelect";
import { Field } from "@/components/Field";
import { NumberInput } from "@/components/memo/NumberInput";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnerArg } from "@/lib/acting-client";
import { readIfuYear, saveIfuYear, type IfuYear } from "@/lib/annual.functions";
import { dz } from "@/lib/dz";
import { useCompany } from "@/lib/use-company";
import { exportIfuRegisters, printIfu } from "@/lib/tax/export-ifu";
import { isIfu } from "@/lib/tax/deadlines";
import { ifuAdjustment, ifuOf } from "@/lib/tax/ifu";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/ifu")({
  head: () => ({
    meta: [
      { title: tr("الضريبة الجزافية IFU — AuditNova") },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: IfuPage,
});

function IfuPage() {
  const ownerArg = useOwnerArg();
  const owner = ownerArg.ownerId ?? "me";
  const [year, setYear] = useState(thisYear());
  const readFn = useTypedServerFn(readIfuYear);
  const { data, error } = useQuery({
    queryKey: ["ifu", owner, year],
    queryFn: () => readFn({ year, ...ownerArg }),
  });
  const company = useCompany();

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("الضريبة الجزافية الوحيدة IFU")}</h1>
          <p className="text-muted-foreground">
            {tr("ضريبة واحدة على رقم الأعمال، تعوّض TVA والضريبة على الربح.")}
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
      {data && !isIfu(data.tax.profile.regime) && (
        <p className="rounded-lg bg-warning/10 p-3">
          {data.tax.profile.regime
            ? tr(
                "نظامك في البطاقة هو النظام الحقيقي، فضريبتك على الربح لا على رقم الأعمال. هنا يمكنك أن تجرّب الحساب فقط.",
              )
            : tr(
                "لم تكتب نظامك الجبائي في البطاقة بعد. الحساب هنا للأشخاص الطبيعيين حتى 8 ملايين دج في السنة.",
              )}{" "}
          <Link
            to={data.tax.profile.regime ? "/dashboard/annual-tax" : "/dashboard/company"}
            className="font-medium text-primary underline"
          >
            {data.tax.profile.regime ? tr("افتح الضريبة السنوية على الربح") : tr("أكمل البطاقة")}
          </Link>
        </p>
      )}
      {data && <IfuWork key={`${owner}-${year}`} year={year} data={data} company={company} />}
    </div>
  );
}

type Typed = IfuYear["typed"];

function IfuWork({
  year,
  data,
  company,
}: {
  year: number;
  data: IfuYear;
  company: Parameters<typeof printIfu>[0]["company"];
}) {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const saveFn = useTypedServerFn(saveIfuYear);
  const auto = data.tax.profile.regime === "auto";
  const [v, setV] = useState<Typed>(data.typed);
  const patch = (p: Partial<Typed>) => setV((x) => ({ ...x, ...p }));
  const save = useMutation({
    mutationFn: () => saveFn({ year, ...v, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُفظت أرقام سنة {{v0}}", { v0: year }));
      void qc.invalidateQueries({ queryKey: ["ifu"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const changed = JSON.stringify(v) !== JSON.stringify(data.typed);
  // Warns before leaving with figures that were typed and not kept.
  useEffect(() => {
    if (!changed) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [changed]);

  const expected = { goods: v.goodsExpected, services: v.servicesExpected };
  const made = { goods: v.goodsMade ?? 0, services: v.servicesMade ?? 0 };
  const plan = ifuOf(expected, auto);
  const end = ifuAdjustment(expected, made, auto);
  const invoiced = ifuOf(data.invoiced, auto);
  const planned = expected.goods + expected.services > 0;
  const closed = v.goodsMade !== null || v.servicesMade !== null;
  const share = Math.min(100, Math.round((invoiced.total / invoiced.ceiling) * 100));
  const when = {
    june: tr("مع G12، قبل 30 جوان {{v0}}", { v0: year }),
    september: tr("من 1 إلى 15 سبتمبر {{v0}}", { v0: year }),
    december: tr("من 1 إلى 15 ديسمبر {{v0}}", { v0: year }),
  };
  const taxLines = (t: ReturnType<typeof ifuOf>, of: { goods: number; services: number }) => [
    ...(of.goods
      ? [
          {
            label: tr("بيع وإنتاج: {{v0}}%", { v0: t.rates.goods * 100 }),
            amount: of.goods * t.rates.goods,
          },
        ]
      : []),
    ...(of.services
      ? [
          {
            label: tr("خدمات وغيرها: {{v0}}%", { v0: t.rates.services * 100 }),
            amount: of.services * t.rates.services,
          },
        ]
      : []),
    {
      label: tr("ضريبة السنة"),
      amount: t.due,
      strong: true,
      note: t.atMinimum ? tr("الحد الأدنى: {{v0}} دج", { v0: dz(t.minimum) }) : undefined,
    },
  ];

  return (
    <>
      <section className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="text-lg font-bold">{tr("ما وصلت إليه في {{v0}}", { v0: year })}</h2>
        <p>
          {tr("فواتير البيع المسجلة هنا: {{v0}} دج من السلع، و{{v1}} دج من الخدمات.", {
            v0: dz(data.invoiced.goods),
            v1: dz(data.invoiced.services),
          })}
        </p>
        <Progress value={share} aria-label={tr("نسبة ما بلغته من السقف")} />
        <p className="text-sm text-muted-foreground">
          {invoiced.overCeiling
            ? tr(
                "تجاوزت سقف {{v0}} دج. النظام الجزافي ينتهي: اتصل بمحاسبك لتنتقل إلى النظام الحقيقي.",
                {
                  v0: dz(invoiced.ceiling),
                },
              )
            : tr("{{v0}}% من السقف، وهو {{v1}} دج في السنة.", {
                v0: share,
                v1: dz(invoiced.ceiling),
              })}
        </p>
        {data.rows.length > 0 && (
          <Button
            variant="outline"
            onClick={() => void exportIfuRegisters(data.rows, company?.legal_name ?? "", year)}
          >
            <FileSpreadsheet aria-hidden /> {tr("سجلّا المشتريات والمبيعات Excel")}
          </Button>
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-lg font-bold">{tr("G12: ما تتوقعه")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr(
                "يُقدَّم قبل 30 جوان {{v0}}. إذا بدأت نشاطك هذه السنة فلا تقدّمه، بل G12 bis فقط.",
                {
                  v0: year,
                },
              )}
            </p>
          </div>
          <Field id="goods-expected" label={tr("رقم أعمال البيع والإنتاج (دج)")}>
            <NumberInput
              id="goods-expected"
              value={v.goodsExpected}
              onChange={(goodsExpected) => patch({ goodsExpected })}
            />
          </Field>
          <Field id="services-expected" label={tr("رقم أعمال الخدمات وغيرها (دج)")}>
            <NumberInput
              id="services-expected"
              value={v.servicesExpected}
              onChange={(servicesExpected) => patch({ servicesExpected })}
            />
          </Field>
          {planned && (
            <>
              <Lines lines={taxLines(plan, expected)} />
              {plan.overCeiling && (
                <p className="rounded-lg bg-warning/10 p-3 text-sm">
                  {tr("هذا فوق سقف النظام الجزافي، وهو {{v0}} دج.", { v0: dz(plan.ceiling) })}
                </p>
              )}
              <h3 className="font-semibold">{tr("متى تدفع")}</h3>
              <Lines
                lines={plan.instalments.map((i) => ({ label: when[i.key], amount: i.amount }))}
              />
            </>
          )}
        </section>

        <section className="space-y-4 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-lg font-bold">{tr("G12 bis: ما حققته")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("يُقدَّم قبل 20 جانفي {{v0}}، وتدفع معه الفرق إن وُجد.", { v0: year + 1 })}
            </p>
          </div>
          <Field id="goods-made" label={tr("رقم أعمال البيع والإنتاج (دج)")}>
            <NumberInput
              id="goods-made"
              value={v.goodsMade ?? 0}
              onChange={(goodsMade) => patch({ goodsMade, servicesMade: v.servicesMade ?? 0 })}
            />
          </Field>
          <Field
            id="services-made"
            label={tr("رقم أعمال الخدمات وغيرها (دج)")}
            help={tr("ضمّ المبيعات اليومية التي لم تكتب لها فاتورة.")}
          >
            <NumberInput
              id="services-made"
              value={v.servicesMade ?? 0}
              onChange={(servicesMade) => patch({ servicesMade, goodsMade: v.goodsMade ?? 0 })}
            />
          </Field>
          {invoiced.total > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                patch({ goodsMade: data.invoiced.goods, servicesMade: data.invoiced.services })
              }
            >
              {tr("خذها من فواتيري")}
            </Button>
          )}
          {closed && (
            <Lines
              lines={[
                ...taxLines(end.after, made),
                ...(planned
                  ? [
                      { label: tr("ما دفعته حسب G12"), amount: -end.before.due },
                      { label: tr("الفرق الذي تدفعه مع G12 bis"), amount: end.extra, strong: true },
                    ]
                  : []),
              ]}
            />
          )}
          {closed && planned && end.before.due > end.after.due && (
            <p className="text-sm">
              {tr("دفعت أكثر من ضريبة ما حققته. اسأل مفتشية الضرائب كيف يُخصم الفرق أو يُسترجع.")}
            </p>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={save.isPending || !changed} onClick={() => save.mutate()}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {changed ? tr("احفظ أرقام {{v0}}", { v0: year }) : tr("محفوظ")}
        </Button>
        {(planned || closed) && (
          <Button
            variant="outline"
            onClick={() =>
              printIfu({
                company,
                year,
                auto,
                expected: planned ? expected : null,
                made: closed ? made : null,
              })
            }
          >
            <Printer aria-hidden /> {tr("اطبع ورقة التحضير")}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {tr(
          "النسب والحدود من CIDTA 282 sexies و365 و365 bis. الورقة تساعدك على ملء G12 وG12 bis، وليست الاستمارة الرسمية.",
        )}
      </p>
    </>
  );
}
