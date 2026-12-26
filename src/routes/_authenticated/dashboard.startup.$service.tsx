import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ensureStartupAccount } from "@/lib/enterprise-access";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  runReadinessAssessment,
  runInvestorReadiness,
  runLabel1275Assessment,
  getGrowthDashboard,
  getRiskPredictions,
  listComplianceAlerts,
  refreshComplianceAlerts,
  updateComplianceAlert,
  getLatestAssessment,
} from "@/lib/startup.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, Loader2, CheckCircle2 } from "lucide-react";
import { StartupCanvas, StartupFinancialPlan } from "@/components/memo/StartupTools";
import { RunError } from "@/components/RunError";
import { codeWord } from "@/lib/code-words";
import { dz } from "@/lib/dz";
import { tr } from "@/lib/tr";
import { SCALE_HINT, ScoreScale } from "@/components/ScoreScale";

const VALID = [
  "readiness",
  "investor",
  "compliance",
  "risk-ai",
  "growth",
  "bmc",
  "financial",
  "label1275",
] as const;
type ServiceId = (typeof VALID)[number];

export const Route = createFileRoute("/_authenticated/dashboard/startup/$service")({
  beforeLoad: ensureStartupAccount,
  component: StartupServicePage,
});

function StartupServicePage() {
  const { service } = Route.useParams();
  const { t } = useTranslation();
  if (!VALID.includes(service as ServiceId)) {
    return <div className="p-8 text-destructive">{tr("خدمة غير موجودة")}</div>;
  }
  const id = service as ServiceId;

  return (
    <div
      className={`p-4 md:p-6 mx-auto space-y-6 ${id === "bmc" || id === "financial" ? "max-w-6xl" : "max-w-4xl"}`}
    >
      <Button variant="ghost" size="sm" asChild>
        <Link to="/dashboard/startup">
          <ArrowLeft className="h-4 w-4 me-2" />
          {t("startup.hub.back")}
        </Link>
      </Button>
      <div>
        <h1 className="text-2xl font-bold">{t(`startup.services.${id}.title`)}</h1>
        <p className="text-muted-foreground mt-1">{t(`startup.services.${id}.longDesc`)}</p>
      </div>
      {id === "readiness" && <ReadinessPanel />}
      {id === "investor" && <InvestorPanel />}
      {id === "compliance" && <CompliancePanel />}
      {id === "risk-ai" && <RiskPanel />}
      {id === "growth" && <GrowthPanel />}
      {id === "bmc" && <StartupCanvas />}
      {id === "financial" && <StartupFinancialPlan />}
      {id === "label1275" && <Label1275Panel />}
    </div>
  );
}

const READINESS = ["management", "finance", "governance", "legal", "risk"] as const;

/** The score was saved, but the assistant wrote nothing about it. */
function assistantSilent(report: unknown) {
  return (
    (report as { assistantAnswered?: boolean } | null | undefined)?.assistantAnswered === false
  );
}

function NoAnswer() {
  const { t } = useTranslation();
  return (
    <p role="status" className="rounded-lg border border-warning/50 bg-warning/10 p-3">
      {t("startup.noAnswer")}
    </p>
  );
}

function ReadinessPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const runFn = useTypedServerFn(runReadinessAssessment);
  const latestFn = useTypedServerFn(getLatestAssessment);
  const { data: latest } = useQuery({
    queryKey: ["startup-assessment", "readiness"],
    queryFn: () => latestFn({ kind: "readiness" }),
  });
  const [scores, setScores] = useState<Partial<Record<(typeof READINESS)[number], number>>>({});
  const [asked, setAsked] = useState(false);
  const missing = READINESS.filter((k) => !scores[k]);
  const [notes, setNotes] = useState("");

  const run = useMutation({
    mutationFn: () => runFn({ ...scores, notes: notes || undefined } as never),
    onSuccess: (res) => {
      if (assistantSilent(res.assessment?.report)) toast.warning(t("startup.noAnswer"));
      else toast.success(t("startup.runDone"));
      qc.invalidateQueries({ queryKey: ["startup-assessment", "readiness"] });
      qc.invalidateQueries({ queryKey: ["startup-overview"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const report = latest?.assessment?.report as Record<string, unknown> | undefined;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("startup.readiness.formTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{tr(SCALE_HINT)}</p>
          {READINESS.map((k) => (
            <ScoreScale
              key={k}
              name={k}
              label={t(`startup.readiness.${k}`)}
              value={scores[k]}
              onChange={(n) => setScores((s) => ({ ...s, [k]: n }))}
              missing={asked && !scores[k]}
            />
          ))}
          <div className="space-y-1">
            <Label>{t("startup.readiness.notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
          </div>
          <Button
            onClick={() => {
              setAsked(true);
              if (missing.length) document.getElementsByName(missing[0])[0]?.focus();
              else run.mutate();
            }}
            disabled={run.isPending}
          >
            {run.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
            {t("startup.readiness.run")}
          </Button>
        </CardContent>
      </Card>
      {latest?.assessment && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("startup.result")}: {latest.assessment.score}/100
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {assistantSilent(report) && <NoAnswer />}
            {typeof report?.diagnosis === "string" && <p>{report.diagnosis}</p>}
            {Array.isArray(report?.actionPlan) && (
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                {(report.actionPlan as string[]).map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function InvestorPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const runFn = useTypedServerFn(runInvestorReadiness);
  const latestFn = useTypedServerFn(getLatestAssessment);
  const { data: latest } = useQuery({
    queryKey: ["startup-assessment", "investor"],
    queryFn: () => latestFn({ kind: "investor" }),
  });
  const [pitchSummary, setPitch] = useState("");
  const [businessModel, setBm] = useState("");
  const [revenueModel, setRm] = useState("");
  const [projections, setProj] = useState("");

  const run = useMutation({
    mutationFn: () => runFn({ pitchSummary, businessModel, revenueModel, projections }),
    onSuccess: () => {
      toast.success(t("startup.runDone"));
      qc.invalidateQueries({ queryKey: ["startup-assessment", "investor"] });
    },
  });

  const report = latest?.assessment?.report as Record<string, unknown> | undefined;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div>
            <Label>{tr("ملخص العرض (Pitch)")}</Label>
            <Textarea value={pitchSummary} onChange={(e) => setPitch(e.target.value)} rows={4} />
          </div>
          <div>
            <Label>{tr("نموذج العمل")}</Label>
            <Textarea value={businessModel} onChange={(e) => setBm(e.target.value)} rows={3} />
          </div>
          <div>
            <Label>{tr("نموذج الإيرادات")}</Label>
            <Textarea value={revenueModel} onChange={(e) => setRm(e.target.value)} rows={3} />
          </div>
          <div>
            <Label>{tr("التوقعات المالية")}</Label>
            <Textarea value={projections} onChange={(e) => setProj(e.target.value)} rows={3} />
          </div>
          <Button onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {t("startup.investor.run")}
          </Button>
          <RunError error={run.error} />
        </CardContent>
      </Card>
      {latest?.assessment && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("startup.result")}: {latest.assessment.score}/100
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {typeof report?.summary === "string" && <p>{report.summary}</p>}
            {Array.isArray(report?.feedback) &&
              (report.feedback as Array<{ area: string; comment: string; rating: string }>).map(
                (f) => (
                  <div key={f.area} className="border-t pt-2">
                    <p className="font-medium">
                      {f.area} — {codeWord(f.rating)}
                    </p>
                    <p className="text-muted-foreground">{f.comment}</p>
                  </div>
                ),
              )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function CompliancePanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listComplianceAlerts);
  const refreshFn = useTypedServerFn(refreshComplianceAlerts);
  const updateFn = useTypedServerFn(updateComplianceAlert);
  const { data, isLoading } = useQuery({
    queryKey: ["startup-compliance"],
    queryFn: () => listFn(),
  });

  const refresh = useMutation({
    mutationFn: () => refreshFn(),
    onSuccess: () => {
      toast.success(t("startup.compliance.refreshed"));
      qc.invalidateQueries({ queryKey: ["startup-compliance"] });
      qc.invalidateQueries({ queryKey: ["startup-overview"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const markDone = useMutation({
    mutationFn: (id: string) => updateFn({ id, status: "done" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["startup-compliance"] }),
  });

  return (
    <div className="space-y-4">
      <Button onClick={() => refresh.mutate()} disabled={refresh.isPending}>
        {t("startup.compliance.refresh")}
      </Button>
      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}
      <div className="space-y-2">
        {(data?.alerts ?? []).map(
          (a: {
            id: string;
            title: string;
            body: string | null;
            severity: string;
            status: string;
          }) => (
            <Card key={a.id}>
              <CardContent className="p-4 flex justify-between gap-3 items-start">
                <div>
                  <div className="flex gap-2 items-center mb-1">
                    <Badge variant={a.severity === "critical" ? "destructive" : "secondary"}>
                      {codeWord(a.severity)}
                    </Badge>
                    {a.status === "done" && <CheckCircle2 className="h-4 w-4 text-success" />}
                  </div>
                  <p className="font-medium">{tr(a.title)}</p>
                  {a.body && <p className="text-sm text-muted-foreground mt-1">{tr(a.body)}</p>}
                </div>
                {a.status === "open" && (
                  <Button size="sm" variant="outline" onClick={() => markDone.mutate(a.id)}>
                    {t("startup.compliance.done")}
                  </Button>
                )}
              </CardContent>
            </Card>
          ),
        )}
      </div>
    </div>
  );
}

function RiskPanel() {
  const { t } = useTranslation();
  const predictFn = useTypedServerFn(getRiskPredictions);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["startup-risk"],
    queryFn: () => predictFn(),
  });

  return (
    <div className="space-y-4">
      <Button variant="outline" onClick={() => refetch()}>
        {t("startup.risk.refresh")}
      </Button>
      {isLoading && <p>{t("common.loading")}</p>}
      {(data?.alerts ?? []).length === 0 && !isLoading && (
        <p className="text-muted-foreground">{t("startup.risk.empty")}</p>
      )}
      {(data?.alerts ?? []).map((a, i) => (
        <Card key={i}>
          <CardContent className="p-4">
            <Badge variant={a.level === "critical" ? "destructive" : "secondary"} className="mb-2">
              {codeWord(a.level)}
            </Badge>
            <p className="font-medium">{tr(a.title)}</p>
            <p className="text-sm text-muted-foreground">{tr(a.body, a.vars)}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function GrowthPanel() {
  const { t } = useTranslation();
  const growthFn = useTypedServerFn(getGrowthDashboard);
  const { data, isLoading } = useQuery({ queryKey: ["startup-growth"], queryFn: () => growthFn() });
  const m = data?.metrics;
  const money = (n: number | null) => (n === null ? "—" : tr("{{v0}} دج", { v0: dz(n) }));

  const items = m?.hasData
    ? [
        {
          label: tr("الإيراد الشهري"),
          value: money(m.revenue),
          rule: tr("إيرادات الفترة على عدد أشهرها"),
        },
        {
          label: tr("المصاريف الشهرية"),
          value: money(m.spending),
          rule: tr("المشتريات ومصاريف التشغيل على عدد الأشهر"),
        },
        {
          label: tr("ما تفقده الخزينة كل شهر"),
          value: m.loss === 0 ? tr("لا شيء") : money(m.loss),
          rule:
            m.loss === 0
              ? tr("الإيراد يغطي المصاريف")
              : tr("المصاريف الشهرية ناقص الإيراد الشهري (Burn)"),
        },
        {
          label: tr("مدة السيولة المتبقية"),
          value:
            m.runwayMonths !== null
              ? tr("{{v0}} شهر", { v0: m.runwayMonths })
              : m.loss === 0
                ? tr("غير محدودة")
                : "—",
          rule: tr("النقدية على ما تفقده الخزينة كل شهر (Runway)"),
        },
        {
          label: tr("نمو الإيراد"),
          value: m.growthRate !== null ? <bdi dir="ltr">{m.growthRate}%</bdi> : "—",
          rule:
            m.growthRate !== null
              ? tr("الإيراد الشهري مقارنة بالفترة السابقة")
              : tr("يحتاج فترتين ماليتين"),
        },
        {
          label: tr("الإيراد الشهري لكل زبون"),
          value: money(m.revenuePerCustomer),
          rule:
            m.revenuePerCustomer !== null
              ? tr("الإيراد الشهري على عدد الزبائن")
              : tr("اكتب عدد الزبائن في الفترة"),
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      {isLoading && <p>{t("common.loading")}</p>}
      {!m?.hasData && !isLoading && (
        <p className="text-muted-foreground">{t("startup.growth.noData")}</p>
      )}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <div key={it.label} className="rounded-xl border bg-card p-4">
            <dt className="text-sm font-medium">{it.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{it.value}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">{it.rule}</dd>
          </div>
        ))}
      </dl>
      <Button asChild variant="outline" size="sm">
        <Link to="/dashboard/kpi">{t("startup.growth.addData")}</Link>
      </Button>
    </div>
  );
}

function Label1275Panel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const runFn = useTypedServerFn(runLabel1275Assessment);
  const latestFn = useTypedServerFn(getLatestAssessment);
  const { data: latest } = useQuery({
    queryKey: ["startup-assessment", "label1275"],
    queryFn: () => latestFn({ kind: "label1275" }),
  });
  const [flags, setFlags] = useState({
    isInnovative: false,
    hasTechComponent: false,
    hasScalability: false,
    hasMarketStudy: false,
    hasPitchDeck: false,
    hasGrowthMetrics: false,
  });
  const [projectDescription, setDesc] = useState("");

  const run = useMutation({
    mutationFn: () => runFn({ ...flags, projectDescription }),
    onSuccess: (res) => {
      if (assistantSilent(res.assessment?.report)) toast.warning(t("startup.noAnswer"));
      else toast.success(t("startup.runDone"));
      qc.invalidateQueries({ queryKey: ["startup-assessment", "label1275"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const report = latest?.assessment?.report as Record<string, unknown> | undefined;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4 space-y-3">
          {Object.keys(flags).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={flags[k as keyof typeof flags]}
                onChange={(e) => setFlags((f) => ({ ...f, [k]: e.target.checked }))}
              />
              {t(`startup.label1275.${k}`)}
            </label>
          ))}
          <div>
            <Label>{t("startup.label1275.projectDescription")}</Label>
            <Textarea
              value={projectDescription}
              onChange={(e) => setDesc(e.target.value)}
              rows={5}
            />
          </div>
          <Button onClick={() => run.mutate()} disabled={run.isPending}>
            {t("startup.label1275.run")}
          </Button>
        </CardContent>
      </Card>
      {latest?.assessment && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("startup.result")}: <bdi dir="ltr">{latest.assessment.score}/100</bdi> —{" "}
              {codeWord(report?.recommendedPath as string | undefined)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            {assistantSilent(report) && <NoAnswer />}
            {typeof report?.advice === "string" && <p>{report.advice}</p>}
            {Array.isArray(report?.gaps) && (
              <ul className="list-disc list-inside text-muted-foreground">
                {(report.gaps as string[]).map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
