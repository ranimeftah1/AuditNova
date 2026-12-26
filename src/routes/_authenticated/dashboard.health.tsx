import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listPeriods, getCompany } from "@/lib/enterprise.functions";
import { ltr } from "@/lib/dz";
import { maturityOf } from "@/lib/period-math";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/health")({
  head: () => ({
    meta: [{ title: tr("تقييم النضج — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: HealthPage,
});

const RULES: Record<string, { label: string; rule: string; missing: string }> = {
  margin: {
    label: "هامش الاستغلال (EBITDA)",
    rule: "25% من الإيرادات أو أكثر تساوي 100",
    missing: "اكتب الإيرادات وEBITDA في الفترة",
  },
  cash: {
    label: "السيولة",
    rule: "ستة أشهر من المصاريف في الخزينة تساوي 100",
    missing: "اكتب النقدية والمصاريف في الفترة",
  },
  debt: {
    label: "الديون",
    rule: "كلما قلّت الديون مقابل الأصول ارتفعت الدرجة",
    missing: "اكتب الأصول والخصوم في الفترة",
  },
  growth: {
    label: "نمو الإيراد",
    rule: "إيراد ثابت يساوي 50، ونمو 20% يساوي 100",
    missing: "يحتاج فترتين ماليتين",
  },
  card: {
    label: "بطاقة المؤسسة",
    rule: "الاسم وNIF وNIS وRC ورقم المادة (AI) والعنوان",
    missing: "",
  },
};
const valueOf = (key: string, v: number) =>
  key === "cash"
    ? tr("{{v0}} شهر", { v0: v })
    : ltr(`${Math.round(key === "growth" ? v : v * 100)}%`);

function HealthPage() {
  const lp = useTypedServerFn(listPeriods);
  const gc = useTypedServerFn(getCompany);
  const { data: periods } = useQuery({ queryKey: ["periods"], queryFn: () => lp() });
  const { data: comp } = useQuery({ queryKey: ["company"], queryFn: () => gc() });
  const { items, total } = maturityOf(periods?.periods ?? [], comp?.company ?? null);

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Activity className="h-6 w-6 text-primary" />
        <h2 className="text-2xl font-bold">{tr("تقييم نضج المؤسسة")}</h2>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{tr("الدرجة الكلية")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-5xl font-bold text-primary">
            {total ?? "—"}
            {total !== null && <span className="text-2xl text-muted-foreground">/100</span>}
          </div>
          <Progress value={total ?? 0} className="mt-3" />
          <p className="mt-3 text-sm text-muted-foreground">
            {tr("متوسط المعايير التي توفرت أرقامها. درجة تعليمية، وليست تنقيطاً بنكياً.")}
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{tr("تفاصيل المعايير")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {!items.length ? (
            <p className="text-muted-foreground text-center py-6">
              {tr("أضف فترة مالية لعرض التقييم")}
            </p>
          ) : (
            items.map((it) => (
              <div key={it.key}>
                <div className="mb-1 flex justify-between gap-3 text-sm">
                  <span className="font-medium">{tr(RULES[it.key].label)}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {it.score === null || it.value === null
                      ? tr("غير محسوب")
                      : tr("{{v0}}، الدرجة {{v1}}", {
                          v0: valueOf(it.key, it.value),
                          v1: it.score,
                        })}
                  </span>
                </div>
                <Progress value={it.score ?? 0} />
                <p className="mt-1 text-xs text-muted-foreground">
                  {tr(it.score === null ? RULES[it.key].missing : RULES[it.key].rule)}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
