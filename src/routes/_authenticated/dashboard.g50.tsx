import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  Calculator,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { getCompany } from "@/lib/enterprise.functions";
import {
  computeG50,
  getMockG50Data,
  listG50Declarations,
  saveG50Declaration,
} from "@/lib/tax.functions";
import type { G50Input, G50Result, TvaLineInput, PayrollInput } from "@/lib/tax/calculations";
import { sanitizeG50Lines } from "@/lib/tax/calculations";
import { exportG50Excel, exportG50Pdf } from "@/lib/tax/export-g50-pdf";
import { useOwnerArg, useActingClient } from "@/lib/acting-client";
import { requestG50Approval } from "@/lib/client-access.functions";
import { tr } from "@/lib/tr";

const STATUS_LABELS: Record<string, string> = {
  draft: "مسودة",
  validated: "مصادق عليه",
  submitted: "مودع",
  paid: "مدفوع",
};
const APPROVAL_LABELS: Record<string, string> = {
  requested: "بانتظار موافقة المؤسسة",
  approved: "وافقت عليه المؤسسة",
  rejected: "أُعيد للتعديل",
};

export const Route = createFileRoute("/_authenticated/dashboard/g50")({
  head: () => ({
    meta: [{ title: tr("تصريح G50 — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: G50Page,
});

const fmt = (n: number) =>
  new Intl.NumberFormat("ar-DZ", {
    style: "currency",
    currency: "DZD",
    maximumFractionDigits: 0,
  }).format(n);

const emptyTva = (): TvaLineInput => ({
  label: "",
  baseHt: 0,
  rateKey: "standard",
  type: "collectee",
});
const emptyPayroll = (): PayrollInput => ({ employeeName: "", grossSalary: 0 });

function G50Page() {
  const qc = useQueryClient();
  const getCo = useTypedServerFn(getCompany);
  const compute = useTypedServerFn(computeG50);
  const save = useTypedServerFn(saveG50Declaration);
  const mockFn = useTypedServerFn(getMockG50Data);
  const listFn = useTypedServerFn(listG50Declarations);
  const requestFn = useTypedServerFn(requestG50Approval);

  const ownerArg = useOwnerArg();
  const acting = useActingClient();
  const { data: companyData } = useQuery({
    queryKey: ["company", ownerArg.ownerId ?? "me"],
    queryFn: () => getCo(ownerArg),
  });
  const { data: listData } = useQuery({
    queryKey: ["g50-list", ownerArg.ownerId ?? "me"],
    queryFn: () => listFn(ownerArg),
  });

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [tvaLines, setTvaLines] = useState<TvaLineInput[]>([]);
  const [payrollLines, setPayrollLines] = useState<PayrollInput[]>([]);
  const [tlsActivity, setTlsActivity] = useState<"none" | "mining" | "pipeline">("none");
  const [tlsBase, setTlsBase] = useState(0);
  const [ibsRegime, setIbsRegime] = useState<"standard" | "production" | "construction">(
    "standard",
  );
  const [ibsBase, setIbsBase] = useState(0);
  const [previousIbs, setPreviousIbs] = useState(0);
  const [result, setResult] = useState<G50Result | null>(null);

  const buildPayload = () => {
    const cleaned = sanitizeG50Lines({ tvaLines, payrollLines });
    return {
      year,
      month,
      ...cleaned,
      tlsActivity,
      tlsBase: tlsActivity === "none" ? 0 : tlsBase,
      ibsRegime,
      ibsBase,
      previousIbsAnnual: previousIbs || undefined,
      ...ownerArg,
    };
  };

  const calcMut = useMutation({
    mutationFn: () => compute(buildPayload() as never),
    onSuccess: (d) => {
      setResult(d.result);
      toast.success(tr("تم حساب التصريح"));
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const saveMut = useMutation({
    mutationFn: () => save(buildPayload() as never),
    onSuccess: (d) => {
      setResult(d.result);
      toast.success(tr("تم حفظ التصريح"));
      qc.invalidateQueries({ queryKey: ["g50-list"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const requestMut = useMutation({
    mutationFn: () => requestFn({ ownerId: acting!.id, year, month }),
    onSuccess: () => {
      toast.success(tr("أُرسل التصريح إلى المؤسسة للموافقة"));
      qc.invalidateQueries({ queryKey: ["g50-list"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const mockMut = useMutation({
    mutationFn: () => mockFn(),
    onSuccess: (d) => {
      const i = d.input as G50Input;
      setYear(i.year);
      setMonth(i.month);
      setTvaLines(i.tvaLines);
      setPayrollLines(i.payrollLines);
      setTlsActivity(i.tlsActivity ?? "none");
      setTlsBase(i.tlsBase ?? 0);
      setIbsRegime(i.ibsRegime);
      setIbsBase(i.ibsBase);
      setPreviousIbs(i.previousIbsAnnual ?? 0);
      setResult(d.result);
      toast.success(tr("تم تحميل بيانات تجريبية"));
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const company = companyData?.company ?? {};

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calculator className="h-7 w-7 text-primary" />
            {tr("تصريح G50 الشهري")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {tr("TVA + IRG + تسبيق IBS — حسابات آلية دقيقة")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => mockMut.mutate()} disabled={mockMut.isPending}>
            <Sparkles className="h-4 w-4 me-1" /> {tr("بيانات تجريبية")}
          </Button>
          <Button variant="outline" onClick={() => calcMut.mutate()} disabled={calcMut.isPending}>
            {calcMut.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Calculator className="h-4 w-4 me-1" />
            )}
            {tr("احسب")}
          </Button>
          <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
            <Save className="h-4 w-4 me-1" /> {acting ? tr("حفظ كمسودة") : tr("حفظ")}
          </Button>
          {acting && (
            <Button
              variant="secondary"
              onClick={() => requestMut.mutate()}
              disabled={requestMut.isPending}
            >
              <Send className="h-4 w-4 me-1" /> {tr("إرسال للموافقة")}
            </Button>
          )}
        </div>
      </div>

      {result && (
        <div
          className={`grid sm:grid-cols-2 gap-3 ${result.tls?.amount ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}
        >
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{tr("TVA الصافية")}</p>
              <p className="text-xl font-bold">{fmt(Math.max(0, result.tva.net))}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{tr("IRG على الأجور")}</p>
              <p className="text-xl font-bold">{fmt(result.payroll.totalIrg)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{tr("تسبيق IBS")}</p>
              <p className="text-xl font-bold">{fmt(result.ibs.acompte)}</p>
            </CardContent>
          </Card>
          {result.tls?.amount ? (
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">{tr("الرسم المحلي للتضامن")}</p>
                <p className="text-xl font-bold">{fmt(result.tls.amount)}</p>
              </CardContent>
            </Card>
          ) : null}
          <Card className="border-primary">
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{tr("المجموع المستحق")}</p>
              <p className="text-xl font-bold text-primary">{fmt(result.totalDue)}</p>
              <Badge variant="secondary" className="mt-1">
                {tr("آجال: {{v0}}", { v0: result.deadline })}
              </Badge>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{tr("الفترة")}</CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label>{tr("السنة")}</Label>
            <Input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="mt-1"
            />
          </div>
          <div>
            <Label>{tr("الشهر")}</Label>
            <Input
              type="number"
              min={1}
              max={12}
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="mt-1"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>TVA</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setTvaLines([...tvaLines, emptyTva()])}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {tvaLines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {tr("لا توجد بنود TVA. اضغط + أو استخدم «بيانات تجريبية».")}
            </p>
          )}
          {tvaLines.map((line, i) => (
            <div key={i} className="grid md:grid-cols-5 gap-2 items-end">
              <div className="md:col-span-2">
                <Label>{tr("الوصف")}</Label>
                <Input
                  value={line.label}
                  onChange={(e) => {
                    const n = [...tvaLines];
                    n[i] = { ...line, label: e.target.value };
                    setTvaLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>{tr("الأساس خارج الرسم")}</Label>
                <Input
                  type="number"
                  value={line.baseHt || ""}
                  onChange={(e) => {
                    const n = [...tvaLines];
                    n[i] = { ...line, baseHt: Number(e.target.value) };
                    setTvaLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>{tr("النسبة")}</Label>
                <Select
                  value={line.rateKey}
                  onValueChange={(v) => {
                    const n = [...tvaLines];
                    n[i] = { ...line, rateKey: v as TvaLineInput["rateKey"] };
                    setTvaLines(n);
                  }}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">19%</SelectItem>
                    <SelectItem value="reduced">9%</SelectItem>
                    <SelectItem value="exempt">0%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Select
                  value={line.type}
                  onValueChange={(v) => {
                    const n = [...tvaLines];
                    n[i] = { ...line, type: v as "collectee" | "deductible" };
                    setTvaLines(n);
                  }}
                >
                  <SelectTrigger className="mt-6">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="collectee">{tr("محصّلة")}</SelectItem>
                    <SelectItem value="deductible">{tr("قابلة للخصم")}</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  size="icon"
                  variant="ghost"
                  className="mt-6"
                  onClick={() => setTvaLines(tvaLines.filter((_, j) => j !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{tr("الأجور (IRG + CNAS)")}</CardTitle>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPayrollLines([...payrollLines, emptyPayroll()])}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {payrollLines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {tr("لا توجد أجور. اضغط + أو استخدم «بيانات تجريبية».")}
            </p>
          )}
          {payrollLines.map((line, i) => (
            <div key={i} className="grid md:grid-cols-4 gap-2 items-end">
              <div>
                <Label>{tr("الاسم")}</Label>
                <Input
                  value={line.employeeName}
                  onChange={(e) => {
                    const n = [...payrollLines];
                    n[i] = { ...line, employeeName: e.target.value };
                    setPayrollLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>{tr("رقم التسجيل")}</Label>
                <Input
                  value={line.matricule ?? ""}
                  onChange={(e) => {
                    const n = [...payrollLines];
                    n[i] = { ...line, matricule: e.target.value };
                    setPayrollLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>{tr("الأجر الخام")}</Label>
                <Input
                  type="number"
                  value={line.grossSalary || ""}
                  onChange={(e) => {
                    const n = [...payrollLines];
                    n[i] = { ...line, grossSalary: Number(e.target.value) };
                    setPayrollLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setPayrollLines(payrollLines.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tr("IBS والرسم المحلي للتضامن")}</CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <Label>{tr("الرسم المحلي للتضامن")}</Label>
            <Select
              value={tlsActivity}
              onValueChange={(v) => setTlsActivity(v as typeof tlsActivity)}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{tr("غير معني (أغلب الأنشطة)")}</SelectItem>
                <SelectItem value="mining">{tr("الأنشطة المنجمية (1.5%)")}</SelectItem>
                <SelectItem value="pipeline">{tr("نقل المحروقات بالأنابيب (3%)")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{tr("أساس الرسم المحلي للتضامن (رقم الأعمال خارج الرسم)")}</Label>
            <Input
              type="number"
              value={tlsActivity === "none" ? "" : tlsBase || ""}
              onChange={(e) => setTlsBase(Number(e.target.value))}
              disabled={tlsActivity === "none"}
              className="mt-1"
            />
          </div>
          <div>
            <Label>{tr("نظام IBS")}</Label>
            <Select value={ibsRegime} onValueChange={(v) => setIbsRegime(v as typeof ibsRegime)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="production">{tr("19% — إنتاج السلع")}</SelectItem>
                <SelectItem value="construction">
                  {tr("23% — البناء والأشغال العمومية والري والسياحة")}
                </SelectItem>
                <SelectItem value="standard">{tr("26% — الأنشطة الأخرى")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{tr("IBS للسنة السابقة")}</Label>
            <Input
              type="number"
              value={previousIbs || ""}
              onChange={(e) => setPreviousIbs(Number(e.target.value))}
              className="mt-1"
              placeholder={tr("لحساب التسبيق 1/12")}
            />
          </div>
        </CardContent>
      </Card>

      {result && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => exportG50Pdf({ company: company as Record<string, string>, result })}
          >
            <Download className="h-4 w-4 me-1" /> PDF
          </Button>
          <Button
            variant="outline"
            onClick={() => exportG50Excel({ company: company as Record<string, string>, result })}
          >
            <FileSpreadsheet className="h-4 w-4 me-1" /> Excel
          </Button>
        </div>
      )}

      {(listData?.declarations?.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{tr("التصاريح المحفوظة")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(listData?.declarations ?? []).map(
              (d: {
                id: string;
                period_year: number;
                period_month: number;
                total_due: number;
                status: string;
                approval_status?: string;
                deadline_date: string | null;
              }) => (
                <div key={d.id} className="flex items-center justify-between border rounded-lg p-3">
                  <span>
                    {d.period_year}/{d.period_month}
                  </span>
                  <span className="flex gap-1.5">
                    <Badge variant={d.status === "draft" ? "outline" : "default"}>
                      {tr(STATUS_LABELS[d.status] ?? d.status)}
                    </Badge>
                    {d.approval_status && d.approval_status !== "none" && (
                      <Badge
                        variant={d.approval_status === "rejected" ? "destructive" : "secondary"}
                      >
                        {tr(APPROVAL_LABELS[d.approval_status] ?? d.approval_status)}
                      </Badge>
                    )}
                  </span>
                  <span className="font-semibold">{fmt(Number(d.total_due))}</span>
                  <span className="text-xs text-muted-foreground">{d.deadline_date ?? "—"}</span>
                </div>
              ),
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
