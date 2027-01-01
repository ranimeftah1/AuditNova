import { createFileRoute, Link } from "@tanstack/react-router";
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
import { useCompany } from "@/lib/use-company";
import {
  getG50Month,
  getMockG50Data,
  listG50Declarations,
  saveG50Declaration,
} from "@/lib/tax.functions";
import type { G50Input, G50Result, TvaLineInput, PayrollInput } from "@/lib/tax/calculations";
import {
  advanceYear,
  calcG50,
  calcTvaSummary,
  NEW_COMPANY_BASE,
  roundDzd,
  sanitizeG50Lines,
} from "@/lib/tax/calculations";
import { exportG50Excel, exportG50Pdf } from "@/lib/tax/export-g50-pdf";
import { useOwnerArg, useActingClient } from "@/lib/acting-client";
import { requestG50Approval } from "@/lib/client-access.functions";
import type { CompanyTax } from "@/lib/company-tax";
import type { IbsRegime } from "@/lib/tax/constants";
import { Checkbox } from "@/components/ui/checkbox";
import { tr } from "@/lib/tr";
import { fmtMoney as fmt, fmtMonth } from "@/lib/format-time";
import { Field } from "@/components/Field";
import { Review } from "@/components/g50/Review";
import { NumberInput } from "@/components/memo/NumberInput";
import { useTrainingStart } from "@/lib/student/use-training-start";
import { dz } from "@/lib/dz";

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
  const monthFn = useTypedServerFn(getG50Month);
  const save = useTypedServerFn(saveG50Declaration);
  const mockFn = useTypedServerFn(getMockG50Data);
  const listFn = useTypedServerFn(listG50Declarations);
  const requestFn = useTypedServerFn(requestG50Approval);

  const ownerArg = useOwnerArg();
  const acting = useActingClient();
  const { data: listData } = useQuery({
    queryKey: ["g50-list", ownerArg.ownerId ?? "me"],
    queryFn: () => listFn(ownerArg),
  });

  // Until the 20th, the return to prepare is the one of the month before.
  const now = new Date();
  if (now.getDate() <= 20) now.setDate(0);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  useTrainingStart((y, m) => {
    setYear(y);
    setMonth(m);
  });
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
  const tax = monthData?.tax;
  const quarterly = Boolean(tax?.quarterly);
  // A quarter is kept under its last month.
  const last = monthData?.period.last;
  useEffect(() => {
    if (quarterly && last) setMonth(last);
  }, [quarterly, last]);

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
    return calcG50({ ...input, quarterly, advance: tax?.advance ?? undefined } as G50Input);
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
    quarterly,
    tax?.advance,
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
      qc.invalidateQueries({ queryKey: ["scf-books"] });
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

  const company = useCompany();

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Calculator className="h-7 w-7 text-primary" />
            {quarterly ? tr("تصريح G50 كل ثلاثة أشهر") : tr("تصريح G50 الشهري")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {quarterly
              ? tr("يتعبّى من فواتير وأجور الثلاثي حسب نظامك في بطاقة المؤسسة.")
              : tr("يتعبّى من فواتير وأجور الشهر، ويمكنك إضافة أسطر يدوية.")}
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

      <div className="grid max-w-md grid-cols-2 gap-4">
        <Field id="g50-year" label={tr("السنة")}>
          <Select value={String(year)} onValueChange={(v) => v && setYear(Number(v))}>
            <SelectTrigger id="g50-year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearsAround(year).map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="g50-month" label={quarterly ? tr("الثلاثي") : tr("الشهر")}>
          <Select value={String(month)} onValueChange={(v) => v && setMonth(Number(v))}>
            <SelectTrigger id="g50-month">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(quarterly ? [3, 6, 9, 12] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {quarterly
                    ? tr("الثلاثي {{v0}}", { v0: m / 3 })
                    : fmtMonth(year, m).replace(/\s*\d{4}\s*/, "")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {result && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
          {tax?.vat !== false && (
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">{tr("TVA الصافية")}</p>
                <p className="text-xl font-bold">{fmt(Math.max(0, result.tva.net))}</p>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{tr("IRG على الأجور")}</p>
              <p className="text-xl font-bold">{fmt(result.payroll.totalIrg)}</p>
            </CardContent>
          </Card>
          {Boolean(result.ibs.number) && (
            <Card>
              <CardContent className="pt-4">
                <p className="text-xs text-muted-foreground">
                  {result.ibs.tax === "irg"
                    ? tr("تسبيق IRG على الأرباح")
                    : tr("التسبيق {{v0}} على IBS", { v0: result.ibs.number })}
                </p>
                <p className="text-xl font-bold">{fmt(result.ibs.acompte)}</p>
              </CardContent>
            </Card>
          )}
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

      {agreement && Boolean(monthData?.counts.invoices || result?.tva.lines.length) && (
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

      {result && monthData && (
        <Review
          year={year}
          month={month}
          current={{
            collected: result.tva.collectee,
            creditCarried,
            creditExpected: monthData.tvaCreditCarried,
            advance: { number: result.ibs.number ?? 0, yearTax: result.ibs.yearTax ?? 0 },
          }}
          addLines={(lines) => setTvaLines([...tvaLines, ...lines])}
        />
      )}

      {tax?.vat === false ? (
        <p className="rounded-lg border p-4">
          {tr(
            "نظامك جزافي: لا TVA في هذا التصريح، بل IRG المقتطع من الأجور فقط. ضريبتك على رقم الأعمال في صفحة IFU.",
          )}{" "}
          <Link to="/dashboard/ifu" className="font-medium text-primary underline">
            {tr("افتح صفحة IFU")}
          </Link>
        </p>
      ) : (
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
                    <Badge
                      variant={fromData(line) ? "secondary" : "outline"}
                      className="font-normal"
                    >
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
                  <NumberInput
                    readOnly={fromData(line)}
                    value={line.baseHt}
                    onChange={(baseHt) => {
                      const n = [...tvaLines];
                      n[i] = { ...line, baseHt };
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
                    aria-label={tr("احذف السطر {{v0}}", { v0: i + 1 })}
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
              <NumberInput id="tva-credit" value={creditCarried} onChange={setCreditCarried} />
            </div>
          </CardContent>
        </Card>
      )}

      {Number(monthData?.stampDuty) > 0 && (
        <p className="rounded-lg bg-warning/10 p-3 text-sm">
          {tr(
            "قبضت من زبائنك نقداً {{v0}} دج كطابع مخالصة. يُدفع للضرائب في خانته الخاصة، وهو غير محسوب في المجموع أعلاه.",
            { v0: dz(Number(monthData?.stampDuty)) },
          )}
        </p>
      )}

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
                  dir="auto"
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
                <NumberInput
                  readOnly={fromData(line)}
                  value={line.grossSalary}
                  onChange={(grossSalary) => {
                    const n = [...payrollLines];
                    n[i] = { ...line, grossSalary };
                    setPayrollLines(n);
                  }}
                  className="mt-1"
                />
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("احذف السطر {{v0}}", { v0: i + 1 })}
                onClick={() => setPayrollLines(payrollLines.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {tax && (
        <AdvanceBlock
          year={year}
          month={month}
          tax={tax}
          result={result}
          regime={ibsRegime}
          setRegime={setIbsRegime}
          base={ibsBase}
          setBase={setIbsBase}
          previous={previousIbs}
          setPrevious={setPreviousIbs}
        />
      )}

      {tax?.vat !== false && (
        <Card>
          <CardHeader>
            <CardTitle>{tr("الرسم المحلي للتضامن")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field
              id="tls"
              label={tr("النشاط")}
              help={tr("يخص الأنشطة المنجمية ونقل المحروقات بالأنابيب فقط (CIDTA 231 مكرر).")}
            >
              <Select
                value={tlsActivity}
                onValueChange={(v) => v && setTlsActivity(v as typeof tlsActivity)}
              >
                <SelectTrigger id="tls">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("غير معني (أغلب الأنشطة)")}</SelectItem>
                  <SelectItem value="mining">{tr("الأنشطة المنجمية (1.5%)")}</SelectItem>
                  <SelectItem value="pipeline">{tr("نقل المحروقات بالأنابيب (3%)")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {tlsActivity !== "none" && (
              <Field id="tls-base" label={tr("رقم الأعمال خارج الرسم (دج)")}>
                <NumberInput id="tls-base" value={tlsBase} onChange={setTlsBase} />
              </Field>
            )}
          </CardContent>
        </Card>
      )}

      {result && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => exportG50Pdf({ company, result })}>
            <Download className="h-4 w-4 me-1" /> PDF
          </Button>
          <Button variant="outline" onClick={() => exportG50Excel({ company, result })}>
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

const yearsAround = (year: number) => {
  const now = new Date().getFullYear();
  return [...new Set([now + 1, now, now - 1, now - 2, now - 3, year])].sort((a, b) => b - a);
};

/** The advance payment on profit: three times a year for a company, twice for a natural person. */
function AdvanceBlock({
  year,
  month,
  tax,
  result,
  regime,
  setRegime,
  base,
  setBase,
  previous,
  setPrevious,
}: {
  year: number;
  month: number;
  tax: CompanyTax;
  result: G50Result | null;
  regime: IbsRegime;
  setRegime: (r: IbsRegime) => void;
  base: number;
  setBase: (n: number) => void;
  previous: number;
  setPrevious: (n: number) => void;
}) {
  // A company without a closed year pays on its capital.
  const [isNew, setIsNew] = useState(false);
  const newCompany = isNew || (base > 0 && !previous);
  if (!tax.advance) return null;
  const irg = tax.advance === "irg";
  const number = result?.ibs.number ?? 0;
  const title = irg ? tr("تسبيق IRG على الأرباح") : tr("تسبيق IBS");
  if (!number) {
    return (
      <p className="rounded-lg border p-4">
        <strong>{title}:</strong>{" "}
        {tax.quarterly
          ? tr("لا يدخل في تصريح الثلاثي. يُدفع قبل 20 مارس وقبل 20 جوان.")
          : irg
            ? tr("لا شيء هذا الشهر. تسبيقان في السنة، مع تصريحَي فيفري وماي.")
            : tr("لا شيء هذا الشهر. ثلاثة في السنة، مع تصاريح فيفري وماي وأكتوبر.")}
      </p>
    );
  }
  const reference = advanceYear(year, month);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {irg
            ? tr("التسبيق {{v0}} من 2: 30% من ضريبة سنة {{v1}} (CIDTA 355).", {
                v0: number,
                v1: reference,
              })
            : tr("التسبيق {{v0}} من 3: 30% من ضريبة سنة {{v1}} (CIDTA 356).", {
                v0: number,
                v1: reference,
              })}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        {!newCompany && (
          <Field
            id="reference-tax"
            label={
              irg
                ? tr("IRG على أرباح سنة {{v0}} (دج)", { v0: reference })
                : tr("IBS سنة {{v0}} (دج)", { v0: reference })
            }
            help={
              number === 1
                ? tr("ضريبة السنة الماضية لم تُصرَّح بعد. يُسوَّى الفرق مع التسبيق الثاني.")
                : undefined
            }
          >
            <NumberInput id="reference-tax" value={previous} onChange={setPrevious} />
          </Field>
        )}
        {!irg && newCompany && (
          <>
            <Field
              id="capital-base"
              label={tr("رأس المال (دج)")}
              help={tr("مؤسسة دون سنة مقفلة: الضريبة تُحسب على 5% من رأس المال.")}
            >
              <NumberInput
                id="capital-base"
                value={roundDzd(base / NEW_COMPANY_BASE)}
                onChange={(n) => setBase(roundDzd(n * NEW_COMPANY_BASE))}
              />
            </Field>
            <Field id="ibs-rate" label={tr("نسبة IBS")}>
              <Select value={regime} onValueChange={(v) => v && setRegime(v as IbsRegime)}>
                <SelectTrigger id="ibs-rate">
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
            </Field>
          </>
        )}
        {!irg && (
          <label className="flex items-center gap-2 sm:col-span-2">
            <Checkbox
              checked={newCompany}
              onCheckedChange={(on) => {
                setIsNew(Boolean(on));
                setPrevious(0);
                setBase(on ? roundDzd(tax.capital * NEW_COMPANY_BASE) : 0);
              }}
            />
            {tr("مؤسسة جديدة: لا سنة مقفلة بعد")}
          </label>
        )}
      </CardContent>
    </Card>
  );
}
