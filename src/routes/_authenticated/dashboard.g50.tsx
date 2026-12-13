import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BookCheck,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  TriangleAlert,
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
  getG50Month,
  getMockG50Data,
  listG50Declarations,
  saveG50Declaration,
} from "@/lib/tax.functions";
import type { G50Input, G50Result, TvaLineInput, PayrollInput } from "@/lib/tax/calculations";
import { calcG50, calcTvaSummary, roundDzd, sanitizeG50Lines } from "@/lib/tax/calculations";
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

const fromData = (l: { source?: string }) => l.source === "invoices" || l.source === "payroll";

/** Totals of the lines that came from invoices and payslips, to see what changed. */
function sourceTotals(tva: TvaLineInput[], pay: PayrollInput[]) {
  const t = calcTvaSummary(tva.filter(fromData));
  return {
    collectee: t.collectee,
    deductible: t.deductible,
    gross: roundDzd(pay.filter(fromData).reduce((s, l) => s + l.grossSalary, 0)),
  };
}

const signed = (n: number) => `${n > 0 ? "+" : ""}${fmt(n)}`;

function G50Page() {
  const qc = useQueryClient();
  const getCo = useTypedServerFn(getCompany);
  const monthFn = useTypedServerFn(getG50Month);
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
  const [creditCarried, setCreditCarried] = useState(0);

  const validPeriod = year >= 2000 && year <= 2100 && month >= 1 && month <= 12;
  const { data: monthData } = useQuery({
    queryKey: ["g50-month", ownerArg.ownerId ?? "me", year, month],
    queryFn: () => monthFn({ year, month, ...ownerArg }),
    enabled: validPeriod,
  });

  // Fill the form once per month opened: the saved declaration if there is one,
  // otherwise the lines built from that month's invoices and payslips. Refetches
  // after a save do not overwrite what is on screen.
  const loadedKey = useRef("");
  useEffect(() => {
    if (!monthData) return;
    const key = `${ownerArg.ownerId ?? "me"}:${year}-${month}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    const saved = monthData.declaration?.input_data as G50Input | undefined;
    if (saved) {
      setTvaLines(saved.tvaLines ?? []);
      setPayrollLines(saved.payrollLines ?? []);
      setTlsActivity(saved.tlsActivity ?? "none");
      setTlsBase(saved.tlsBase ?? 0);
      setIbsRegime(saved.ibsRegime ?? "standard");
      setIbsBase(saved.ibsBase ?? 0);
      setPreviousIbs(saved.previousIbsAnnual ?? 0);
      setCreditCarried(saved.tvaCreditCarried ?? monthData.tvaCreditCarried);
    } else {
      setTvaLines(monthData.sources.tvaLines);
      setPayrollLines(monthData.sources.payrollLines);
      setCreditCarried(monthData.tvaCreditCarried);
    }
  }, [monthData, ownerArg.ownerId, year, month]);

  const declaration = monthData?.declaration ?? null;
  const sources = monthData?.sources;

  // What changed in the invoices and payslips since this declaration was saved.
  const drift = useMemo(() => {
    if (!declaration || !sources) return null;
    const now = sourceTotals(sources.tvaLines, sources.payrollLines);
    const was = sourceTotals(tvaLines, payrollLines);
    const d = {
      collectee: roundDzd(now.collectee - was.collectee),
      deductible: roundDzd(now.deductible - was.deductible),
      gross: roundDzd(now.gross - was.gross),
    };
    return d.collectee || d.deductible || d.gross ? d : null;
  }, [declaration, sources, tvaLines, payrollLines]);

  const refreshFromData = () => {
    if (!sources) return;
    setTvaLines([...sources.tvaLines, ...tvaLines.filter((l) => !fromData(l))]);
    setPayrollLines([...sources.payrollLines, ...payrollLines.filter((l) => !fromData(l))]);
    toast.success(tr("حُدّثت الأسطر من فواتير وأجور الشهر"));
  };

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
      tvaCreditCarried: creditCarried || undefined,
      ...ownerArg,
    };
  };

  // The summary follows every change on screen; the server recomputes on save.
  const result: G50Result | null = useMemo(() => {
    if (!validPeriod) return null;
    const { ownerId: _o, ...input } = buildPayload();
    return calcG50(input as G50Input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    validPeriod,
    year,
    month,
    tvaLines,
    payrollLines,
    tlsActivity,
    tlsBase,
    ibsRegime,
    ibsBase,
    previousIbs,
    creditCarried,
  ]);

  // Agreement between the declaration and the month's invoices.
  const agreement =
    result && sources
      ? {
          collectee: roundDzd(result.tva.collectee - sources.invoiceTva.collectee),
          deductible: roundDzd(result.tva.deductible - sources.invoiceTva.deductible),
        }
      : null;

  const saveMut = useMutation({
    mutationFn: () => save(buildPayload() as never),
    onSuccess: () => {
      toast.success(
        acting ? tr("حُفظ التصريح كمسودة") : tr("حُفظ التصريح وسُجّل قيد تسوية TVA في المحاسبة"),
      );
      qc.invalidateQueries({ queryKey: ["g50-list"] });
      qc.invalidateQueries({ queryKey: ["g50-month"] });
      qc.invalidateQueries({ queryKey: ["scf-entries"] });
      qc.invalidateQueries({ queryKey: ["scf-balance"] });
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
      loadedKey.current = `${ownerArg.ownerId ?? "me"}:${i.year}-${i.month}`;
      setYear(i.year);
      setMonth(i.month);
      setTvaLines(i.tvaLines);
      setPayrollLines(i.payrollLines);
      setTlsActivity(i.tlsActivity ?? "none");
      setTlsBase(i.tlsBase ?? 0);
      setIbsRegime(i.ibsRegime);
      setIbsBase(i.ibsBase);
      setPreviousIbs(i.previousIbsAnnual ?? 0);
      setCreditCarried(0);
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
            {tr("يتعبّى من فواتير وأجور الشهر، ويمكنك إضافة أسطر يدوية.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => mockMut.mutate()} disabled={mockMut.isPending}>
            <Sparkles className="h-4 w-4 me-1" /> {tr("بيانات تجريبية")}
          </Button>
          <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending || !validPeriod}>
            {saveMut.isPending ? (
              <Loader2 className="h-4 w-4 me-1 animate-spin" />
            ) : (
              <Save className="h-4 w-4 me-1" />
            )}
            {acting ? tr("حفظ كمسودة") : tr("حفظ")}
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
        <div className="grid sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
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
          {result.tva.creditToCarry > 0 && (
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">
                  {tr("رصيد TVA يُرحَّل للشهر القادم")}
                </p>
                <p className="text-xl font-bold">{fmt(result.tva.creditToCarry)}</p>
              </CardContent>
            </Card>
          )}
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

      {drift && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
        >
          <div className="flex items-start gap-2">
            <TriangleAlert className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
            <div>
              <p className="font-medium">{tr("تغيّرت فواتير أو أجور هذا الشهر بعد حفظ التصريح")}</p>
              <p className="text-muted-foreground">
                {[
                  drift.collectee
                    ? tr("TVA المحصّلة {{v0}}", { v0: signed(drift.collectee) })
                    : null,
                  drift.deductible
                    ? tr("TVA القابلة للاسترجاع {{v0}}", { v0: signed(drift.deductible) })
                    : null,
                  drift.gross ? tr("الأجور الخام {{v0}}", { v0: signed(drift.gross) }) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={refreshFromData}>
            <RefreshCw className="h-4 w-4 me-1" /> {tr("تحديث من الفواتير والأجور")}
          </Button>
        </div>
      )}

      {agreement && (
        <div className="flex flex-wrap items-start gap-2 rounded-lg border p-3 text-sm">
          {agreement.collectee === 0 && agreement.deductible === 0 ? (
            <>
              <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 shrink-0" />
              <p>
                {tr("TVA في التصريح مطابقة لفواتير الشهر ({{v0}} فاتورة).", {
                  v0: monthData?.counts.invoices ?? 0,
                })}
              </p>
            </>
          ) : (
            <>
              <TriangleAlert className="h-4 w-4 mt-0.5 text-amber-600 shrink-0" />
              <div>
                <p className="font-medium">{tr("TVA في التصريح لا تطابق فواتير الشهر")}</p>
                <p className="text-muted-foreground">
                  {[
                    agreement.collectee
                      ? tr("المحصّلة: {{v0}} عن الفواتير", { v0: signed(agreement.collectee) })
                      : null,
                    agreement.deductible
                      ? tr("القابلة للاسترجاع: {{v0}} عن الفواتير", {
                          v0: signed(agreement.deductible),
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {" — "}
                  {tr("السبب عادة أسطر يدوية أو فواتير لم تُسجَّل في المنصة.")}
                </p>
              </div>
            </>
          )}
          {!acting && declaration?.status === "validated" && (
            <p className="w-full flex items-center gap-2 text-muted-foreground">
              <BookCheck className="h-4 w-4 shrink-0" />
              {tr("قيد تسوية TVA لهذا التصريح مسجّل في المحاسبة (4457 / 4456 / 44551).")}
            </p>
          )}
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
            aria-label={tr("إضافة سطر TVA يدوي")}
            onClick={() => setTvaLines([...tvaLines, { ...emptyTva(), source: "manual" }])}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {tvaLines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {tr(
                "لا توجد فواتير لهذا الشهر. سجّل فواتير البيع والشراء في صفحة الفواتير، أو أضف سطراً يدوياً بـ +.",
              )}
            </p>
          )}
          {tvaLines.map((line, i) => (
            <div key={i} className="grid md:grid-cols-5 gap-2 items-end">
              <div className="md:col-span-2">
                <Label className="flex items-center gap-2">
                  {tr("الوصف")}
                  <Badge variant={fromData(line) ? "secondary" : "outline"} className="font-normal">
                    {fromData(line) ? tr("من الفواتير") : tr("يدوي")}
                  </Badge>
                </Label>
                <Input
                  readOnly={fromData(line)}
                  value={fromData(line) ? tr(line.label) : line.label}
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
                  readOnly={fromData(line)}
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
                  disabled={fromData(line)}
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
                  disabled={fromData(line)}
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
          <div className="grid md:grid-cols-5 gap-2 items-end border-t pt-3">
            <div className="md:col-span-2">
              <Label htmlFor="tva-credit">{tr("رصيد TVA المرحّل من الشهر السابق")}</Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                {tr("يُعبّأ من تصريح الشهر السابق ويُخصم من TVA المستحقة.")}
              </p>
            </div>
            <Input
              id="tva-credit"
              type="number"
              min={0}
              value={creditCarried || ""}
              onChange={(e) => setCreditCarried(Math.max(0, Number(e.target.value)))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{tr("الأجور (IRG + CNAS)")}</CardTitle>
          <Button
            size="sm"
            variant="outline"
            aria-label={tr("إضافة أجر يدوي")}
            onClick={() =>
              setPayrollLines([...payrollLines, { ...emptyPayroll(), source: "manual" }])
            }
          >
            <Plus className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {payrollLines.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {tr(
                "لا توجد قسائم أجور لهذا الشهر. أنشئها في صفحة الأجور، أو أضف أجراً يدوياً بـ +.",
              )}
            </p>
          )}
          {payrollLines.map((line, i) => (
            <div key={i} className="grid md:grid-cols-4 gap-2 items-end">
              <div>
                <Label className="flex items-center gap-2">
                  {tr("الاسم")}
                  <Badge variant={fromData(line) ? "secondary" : "outline"} className="font-normal">
                    {fromData(line) ? tr("من الأجور") : tr("يدوي")}
                  </Badge>
                </Label>
                <Input
                  readOnly={fromData(line)}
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
                  readOnly={fromData(line)}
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
                  readOnly={fromData(line)}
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
                <button
                  type="button"
                  key={d.id}
                  onClick={() => {
                    setYear(d.period_year);
                    setMonth(d.period_month);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className={`w-full text-start flex items-center justify-between border rounded-lg p-3 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${d.period_year === year && d.period_month === month ? "border-primary" : ""}`}
                >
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
                </button>
              ),
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
