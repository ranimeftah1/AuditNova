import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles, Scale, Loader2 } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listOpportunities, type OpportunityRow } from "@/lib/opportunities.functions";
import { compareOpportunitiesAi } from "@/lib/portfolio.functions";
import { formatDzd } from "@/lib/portfolio-math";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/comparison")({
  head: () => ({
    meta: [{ title: tr("مقارنة الفرص — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: ComparisonPage,
});

// Distinct, colour-blind-safe series colours (one per compared company).
const SERIES = ["#2563eb", "#d97706", "#059669", "#9333ea"];

const SCORES: { key: keyof OpportunityRow; label: string }[] = trDeep([
  { key: "score_financial", label: "مالي" },
  { key: "score_legal", label: "قانوني" },
  { key: "score_market", label: "السوق" },
  { key: "score_risk", label: "التحكم في المخاطر" },
  { key: "score_team", label: "الفريق" },
]);

const REC_LABELS: Record<OpportunityRow["recommendation"], string> = trDeep({
  go: "استثمار",
  hold: "انتظار",
  no_go: "رفض",
  pending: "قيد الدراسة",
});

type Row = {
  label: string;
  value: (o: OpportunityRow) => number | null;
  format: (n: number | null) => string;
  /** Which value is better: the highest or the lowest. */
  best?: "max" | "min";
};

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

const ROWS: Row[] = trDeep([
  { label: "المبلغ المطلوب", value: (o) => num(o.ticket_size_dzd), format: formatDzd },
  { label: "التقييم", value: (o) => num(o.valuation_dzd), format: formatDzd, best: "min" },
  { label: "رقم الأعمال", value: (o) => num(o.revenue_dzd), format: formatDzd, best: "max" },
  { label: "EBITDA", value: (o) => num(o.ebitda_dzd), format: formatDzd, best: "max" },
  {
    label: "مضاعف التقييم / رقم الأعمال",
    value: (o) => {
      const v = num(o.valuation_dzd);
      const r = num(o.revenue_dzd);
      return v && r ? v / r : null;
    },
    format: (n) => (n == null ? "—" : `${n.toFixed(1)}×`),
    best: "min",
  },
  ...SCORES.map((s) => ({
    label: tr("نقطة: {{v0}}", { v0: s.label }),
    value: (o: OpportunityRow) => num(o[s.key]),
    format: (n: number | null) => (n == null ? "—" : tr("{{v0}} من 100", { v0: Math.round(n) })),
    best: "max" as const,
  })),
  {
    label: "النقطة الإجمالية",
    value: (o) => num(o.score_overall),
    format: (n) => (n == null ? "—" : tr("{{v0}} من 100", { v0: Math.round(n) })),
    best: "max",
  },
]);

function ComparisonPage() {
  const listFn = useTypedServerFn(listOpportunities);
  const aiFn = useTypedServerFn(compareOpportunitiesAi);
  const { data, isLoading, error } = useQuery({
    queryKey: ["opportunities", "all"],
    queryFn: () => listFn({}),
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [memo, setMemo] = useState<string | null>(null);

  const selected = useMemo(
    () =>
      picked.map((id) => (data ?? []).find((o) => o.id === id)).filter(Boolean) as OpportunityRow[],
    [picked, data],
  );

  const toggle = (id: string) => {
    setMemo(null);
    setPicked((p) => {
      if (p.includes(id)) return p.filter((x) => x !== id);
      if (p.length >= 4) {
        toast.error(tr("يمكن مقارنة 4 فرص على الأكثر"));
        return p;
      }
      return [...p, id];
    });
  };

  const ai = useMutation({
    mutationFn: () => aiFn({ ids: picked }),
    onSuccess: (r) => setMemo(r.text),
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Scale className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">{tr("مقارنة الفرص")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr("اختر من 2 إلى 4 فرص من قائمة متابعتك لمقارنتها جنباً إلى جنب.")}
          </p>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {tr("فرصك ({{v0}})", { v0: data?.length ?? 0 })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>}
          {!isLoading && (data ?? []).length === 0 && (
            <div className="text-sm text-muted-foreground space-y-2">
              <p>{tr("لا توجد فرص في قائمة متابعتك بعد.")}</p>
              <Button asChild size="sm" variant="outline">
                <Link to="/dashboard/discovery">{tr("اكتشاف الشركات")}</Link>
              </Button>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-2">
            {(data ?? []).map((o) => (
              <label
                key={o.id}
                className="flex items-center gap-3 rounded-md border px-3 py-2 cursor-pointer hover:bg-muted/50"
              >
                <Checkbox checked={picked.includes(o.id)} onCheckedChange={() => toggle(o.id)} />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">{o.company_name}</span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {[o.sector, o.stage].filter(Boolean).join(" · ") || "—"}
                  </span>
                </span>
                <Badge variant="outline">{REC_LABELS[o.recommendation]}</Badge>
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {selected.length >= 2 ? (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{tr("النقاط حسب المعيار (من 100)")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {SCORES.map((sc) => (
                <div key={String(sc.key)} className="grid grid-cols-[110px_1fr] items-center gap-3">
                  <span className="text-sm text-muted-foreground">{sc.label}</span>
                  <div className="space-y-1">
                    {selected.map((o, i) => {
                      const v = num(o[sc.key]);
                      return (
                        <div key={o.id} className="flex items-center gap-2">
                          <div className="h-3 flex-1 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${v ?? 0}%`, background: SERIES[i] }}
                              title={`${o.company_name}: ${v ?? "—"}`}
                            />
                          </div>
                          <span className="w-8 text-xs tabular-nums text-end">{v ?? "—"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-4 pt-1 text-xs">
                {selected.map((o, i) => (
                  <span key={o.id} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: SERIES[i] }} />
                    {o.company_name}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-start">{tr("المعيار")}</TableHead>
                    {selected.map((o, i) => (
                      <TableHead key={o.id} className="text-start">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: SERIES[i] }}
                          />
                          {o.company_name}
                        </span>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ROWS.map((r) => {
                    const values = selected.map((o) => r.value(o));
                    const known = values.filter((v): v is number => v != null);
                    const best =
                      r.best && known.length > 1
                        ? r.best === "max"
                          ? Math.max(...known)
                          : Math.min(...known)
                        : null;
                    return (
                      <TableRow key={r.label}>
                        <TableCell className="font-medium">{r.label}</TableCell>
                        {values.map((v, i) => (
                          <TableCell
                            key={selected[i].id}
                            className={
                              v != null && v === best ? "font-semibold text-emerald-700" : ""
                            }
                          >
                            {r.format(v)}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
                  <TableRow>
                    <TableCell className="font-medium">{tr("التوصية الحالية")}</TableCell>
                    {selected.map((o) => (
                      <TableCell key={o.id}>{REC_LABELS[o.recommendation]}</TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <p className="text-xs text-muted-foreground">
            {tr("الأفضل في كل سطر بالأخضر: الأعلى للنقاط ورقم الأعمال، والأقل للتقييم ومضاعفه.")}
          </p>

          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between gap-2">
              <CardTitle className="text-sm">{tr("رأي المساعد الذكي")}</CardTitle>
              <Button size="sm" onClick={() => ai.mutate()} disabled={ai.isPending}>
                {ai.isPending ? (
                  <Loader2 className="h-4 w-4 me-1 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 me-1" />
                )}
                {memo ? tr("إعادة التحليل") : tr("تحليل المقارنة")}
              </Button>
            </CardHeader>
            <CardContent>
              {memo ? (
                <p className="text-sm whitespace-pre-wrap leading-7">{memo}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {tr(
                    "يرتّب المساعد الفرص المختارة ويقترح الخطوة التالية، اعتماداً على أرقامها ونقاطها فقط.",
                  )}
                </p>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {tr("اختر فرصتين على الأقل لعرض المقارنة.")}
        </p>
      )}
    </div>
  );
}
