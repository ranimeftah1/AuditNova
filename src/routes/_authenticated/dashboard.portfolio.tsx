import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Briefcase,
  Plus,
  TrendingUp,
  Wallet,
  AlertTriangle,
  Building2,
  Trash2,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  addPortfolioUpdate,
  deleteInvestment,
  deletePortfolioUpdate,
  listPortfolio,
  upsertInvestment,
  type PortfolioInvestment,
} from "@/lib/portfolio.functions";
import { listOpportunities } from "@/lib/opportunities.functions";
import { currentValue, daysSinceFollowUp, formatDzd } from "@/lib/portfolio-math";
import { formatDate } from "@/lib/admin-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/portfolio")({
  head: () => ({
    meta: [{ title: tr("المحفظة — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: PortfolioPage,
});

const HEALTH: Record<"green" | "amber" | "red", { label: string; cls: string }> = trDeep({
  green: { label: "جيدة", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  amber: { label: "تحتاج متابعة", cls: "bg-amber-100 text-amber-800 border-amber-200" },
  red: { label: "في خطر", cls: "bg-red-100 text-red-800 border-red-200" },
});

const STATUS_LABELS: Record<PortfolioInvestment["status"], string> = trDeep({
  active: "نشط",
  exited: "تم الخروج",
  written_off: "شُطب",
});

/** A follow-up older than a quarter plus a margin is overdue. */
const OVERDUE_DAYS = 100;

const toNum = (s: string) => (s.trim() === "" ? null : Number(s.replace(/\s/g, "")));
const fmtMultiple = (n: number | null) =>
  n == null || !Number.isFinite(n) ? "—" : `${n.toFixed(2)}×`;

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="p-4 flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold tabular-nums">{value}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

function PortfolioPage() {
  const listFn = useTypedServerFn(listPortfolio);
  const { data, isLoading, error } = useQuery({ queryKey: ["portfolio"], queryFn: () => listFn() });
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = data ?? [];
  const invested = rows.reduce((s, r) => s + r.amount_dzd, 0);
  const value = rows.reduce((s, r) => s + currentValue(r), 0);
  const active = rows.filter((r) => r.status === "active");
  const alerts = active.filter(
    (r) => daysSinceFollowUp(r) > OVERDUE_DAYS || r.updates.at(-1)?.health === "red",
  );
  const open = rows.find((r) => r.id === openId) ?? null;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Briefcase className="h-7 w-7 text-primary" />
          <div>
            <h1 className="text-2xl font-bold">{tr("المحفظة")}</h1>
            <p className="text-sm text-muted-foreground">
              {tr("متابعة الشركات التي استثمرت فيها وتقييم أدائها دورياً.")}
            </p>
          </div>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4 me-1" /> {tr("إضافة استثمار")}
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi
          icon={Wallet}
          label={tr("المبلغ المستثمر")}
          value={formatDzd(invested)}
          hint={tr("{{v0}} استثمار", { v0: rows.length })}
        />
        <Kpi
          icon={TrendingUp}
          label={tr("القيمة الحالية")}
          value={formatDzd(value)}
          hint={tr("حصتك × آخر تقييم")}
        />
        <Kpi
          icon={Briefcase}
          label={tr("مضاعف رأس المال (MOIC)")}
          value={fmtMultiple(invested ? value / invested : null)}
          hint={tr("القيمة الحالية ÷ المبلغ المستثمر")}
        />
        <Kpi
          icon={AlertTriangle}
          label={tr("تحتاج انتباهك")}
          value={String(alerts.length)}
          hint={tr("متابعة متأخرة (+{{v0}} يوم) أو حالة حمراء", { v0: OVERDUE_DAYS })}
        />
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">{tr("الشركة")}</TableHead>
                <TableHead className="text-start">{tr("تاريخ الاستثمار")}</TableHead>
                <TableHead className="text-start">{tr("المبلغ")}</TableHead>
                <TableHead className="text-start">{tr("الحصة")}</TableHead>
                <TableHead className="text-start">{tr("القيمة الحالية")}</TableHead>
                <TableHead className="text-start">{tr("المضاعف")}</TableHead>
                <TableHead className="text-start">{tr("آخر متابعة")}</TableHead>
                <TableHead className="text-start">{tr("الحالة")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground">
                    {tr("جارٍ التحميل…")}
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {tr(
                      "لا توجد استثمارات بعد. أضف أول استثمار، أو حوّل فرصة من قائمة المتابعة بعد إتمام الصفقة.",
                    )}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => {
                const v = currentValue(r);
                const last = r.updates.at(-1);
                const late = r.status === "active" && daysSinceFollowUp(r) > OVERDUE_DAYS;
                return (
                  <TableRow key={r.id} className="cursor-pointer" onClick={() => setOpenId(r.id)}>
                    <TableCell>
                      <span className="font-medium">{r.company_name}</span>
                      <span className="block text-xs text-muted-foreground">{r.sector ?? "—"}</span>
                    </TableCell>
                    <TableCell className="text-sm">{formatDate(r.invested_on)}</TableCell>
                    <TableCell className="tabular-nums">{formatDzd(r.amount_dzd)}</TableCell>
                    <TableCell className="tabular-nums">
                      {r.equity_pct != null ? `${r.equity_pct}%` : "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatDzd(v)}</TableCell>
                    <TableCell className="tabular-nums">{fmtMultiple(v / r.amount_dzd)}</TableCell>
                    <TableCell className="text-sm">
                      {last ? formatDate(last.period_end) : tr("لا توجد")}
                      {late && <span className="block text-xs text-amber-700">{tr("متأخرة")}</span>}
                    </TableCell>
                    <TableCell>
                      {r.status === "active" && last ? (
                        <Badge variant="outline" className={HEALTH[last.health].cls}>
                          {HEALTH[last.health].label}
                        </Badge>
                      ) : (
                        <Badge variant="outline">{STATUS_LABELS[r.status]}</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {adding && <InvestmentDialog onClose={() => setAdding(false)} />}
      {open && <DetailDialog inv={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function InvestmentDialog({ inv, onClose }: { inv?: PortfolioInvestment; onClose: () => void }) {
  const qc = useQueryClient();
  const saveFn = useTypedServerFn(upsertInvestment);
  const oppsFn = useTypedServerFn(listOpportunities);
  const opps = useQuery({
    queryKey: ["opportunities", "all"],
    queryFn: () => oppsFn({}),
    enabled: !inv,
  });
  const [oppId, setOppId] = useState<string>("none");
  const [name, setName] = useState(inv?.company_name ?? "");
  const [sector, setSector] = useState(inv?.sector ?? "");
  const [date, setDate] = useState(inv?.invested_on ?? new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState(inv ? String(inv.amount_dzd) : "");
  const [equity, setEquity] = useState(inv?.equity_pct != null ? String(inv.equity_pct) : "");
  const [entryVal, setEntryVal] = useState(
    inv?.entry_valuation_dzd != null ? String(inv.entry_valuation_dzd) : "",
  );
  const [curVal, setCurVal] = useState(
    inv?.current_valuation_dzd != null ? String(inv.current_valuation_dzd) : "",
  );
  const [status, setStatus] = useState<PortfolioInvestment["status"]>(inv?.status ?? "active");
  const [exitAmount, setExitAmount] = useState(
    inv?.exit_amount_dzd != null ? String(inv.exit_amount_dzd) : "",
  );
  const [notes, setNotes] = useState(inv?.notes ?? "");

  const pickOpp = (id: string) => {
    setOppId(id);
    const o = (opps.data ?? []).find((x) => x.id === id);
    if (!o) return;
    setName(o.company_name);
    setSector(o.sector ?? "");
    if (o.ticket_size_dzd) setAmount(String(o.ticket_size_dzd));
    if (o.valuation_dzd) {
      setEntryVal(String(o.valuation_dzd));
      setCurVal(String(o.valuation_dzd));
      if (o.ticket_size_dzd) {
        setEquity(((Number(o.ticket_size_dzd) / Number(o.valuation_dzd)) * 100).toFixed(2));
      }
    }
  };

  const save = useMutation({
    mutationFn: () => {
      const amt = toNum(amount);
      if (!name.trim()) throw new Error(tr("اكتب اسم الشركة"));
      if (!amt || amt <= 0) throw new Error(tr("المبلغ المستثمر: رقم أكبر من صفر"));
      const eq = toNum(equity);
      if (eq != null && (eq <= 0 || eq > 100)) throw new Error(tr("الحصة: بين 0 و 100%"));
      return saveFn({
        id: inv?.id,
        opportunity_id: inv ? inv.opportunity_id : oppId === "none" ? null : oppId,
        company_name: name.trim(),
        sector: sector.trim() || null,
        invested_on: date,
        amount_dzd: amt,
        equity_pct: eq,
        entry_valuation_dzd: toNum(entryVal),
        current_valuation_dzd: toNum(curVal),
        status,
        exit_amount_dzd: status === "exited" ? toNum(exitAmount) : null,
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      toast.success(inv ? tr("تم حفظ التعديلات") : tr("أُضيف الاستثمار إلى المحفظة"));
      qc.invalidateQueries({ queryKey: ["portfolio"] });
      qc.invalidateQueries({ queryKey: ["opportunities"] });
      onClose();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-start">
            {inv ? tr("تعديل الاستثمار") : tr("إضافة استثمار")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {!inv && (
            <div className="space-y-1.5">
              <Label>{tr("من قائمة المتابعة (اختياري)")}</Label>
              <Select value={oppId} onValueChange={pickOpp}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("إدخال يدوي")}</SelectItem>
                  {(opps.data ?? []).map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.company_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pf-name">{tr("الشركة *")}</Label>
              <Input id="pf-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-sector">{tr("القطاع")}</Label>
              <Input id="pf-sector" value={sector} onChange={(e) => setSector(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-date">{tr("تاريخ الاستثمار *")}</Label>
              <Input
                id="pf-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-amount">{tr("المبلغ المستثمر (دج) *")}</Label>
              <Input
                id="pf-amount"
                inputMode="numeric"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-eq">{tr("الحصة (%)")}</Label>
              <Input
                id="pf-eq"
                inputMode="decimal"
                value={equity}
                onChange={(e) => setEquity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-entry">{tr("التقييم عند الدخول (دج)")}</Label>
              <Input
                id="pf-entry"
                inputMode="numeric"
                value={entryVal}
                onChange={(e) => setEntryVal(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-cur">{tr("آخر تقييم (دج)")}</Label>
              <Input
                id="pf-cur"
                inputMode="numeric"
                value={curVal}
                onChange={(e) => setCurVal(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{tr("الحالة")}</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as PortfolioInvestment["status"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {status === "exited" && (
              <div className="space-y-1.5 col-span-2">
                <Label htmlFor="pf-exit">{tr("مبلغ الخروج المحصّل (دج)")}</Label>
                <Input
                  id="pf-exit"
                  inputMode="numeric"
                  value={exitAmount}
                  onChange={(e) => setExitAmount(e.target.value)}
                />
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-notes">{tr("ملاحظات")}</Label>
            <Textarea
              id="pf-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {!inv && oppId !== "none" && (
            <p className="text-xs text-muted-foreground">
              {tr("تُغلق الفرصة في قائمة المتابعة تلقائياً بتوصية «استثمار».")}
            </p>
          )}
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {inv ? tr("حفظ التعديلات") : tr("إضافة إلى المحفظة")}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {tr("إلغاء")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DetailDialog({ inv, onClose }: { inv: PortfolioInvestment; onClose: () => void }) {
  const qc = useQueryClient();
  const addFn = useTypedServerFn(addPortfolioUpdate);
  const delUpdateFn = useTypedServerFn(deletePortfolioUpdate);
  const delFn = useTypedServerFn(deleteInvestment);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 10));
  const [revenue, setRevenue] = useState("");
  const [ebitda, setEbitda] = useState("");
  const [cash, setCash] = useState("");
  const [employees, setEmployees] = useState("");
  const [health, setHealth] = useState<"green" | "amber" | "red">("green");
  const [note, setNote] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: ["portfolio"] });
  const add = useMutation({
    mutationFn: () =>
      addFn({
        investment_id: inv.id,
        period_end: period,
        revenue_dzd: toNum(revenue),
        ebitda_dzd: toNum(ebitda),
        cash_dzd: toNum(cash),
        employees: toNum(employees),
        health,
        note: note.trim() || null,
      }),
    onSuccess: () => {
      toast.success(tr("سُجّلت المتابعة"));
      setRevenue("");
      setEbitda("");
      setCash("");
      setEmployees("");
      setNote("");
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const removeUpdate = useMutation({
    mutationFn: (id: string) => delUpdateFn({ id }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const remove = useMutation({
    mutationFn: () => delFn({ id: inv.id }),
    onSuccess: () => {
      toast.success(tr("حُذف الاستثمار من المحفظة"));
      refresh();
      onClose();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const chart = useMemo(
    () =>
      inv.updates.map((u) => ({
        period: u.period_end.slice(0, 7),
        revenue: u.revenue_dzd,
        cash: u.cash_dzd,
      })),
    [inv.updates],
  );
  const v = currentValue(inv);

  if (editing) return <InvestmentDialog inv={inv} onClose={() => setEditing(false)} />;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-start flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" /> {inv.company_name}
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">{tr("المستثمر")}</p>
            <p className="font-semibold tabular-nums">{formatDzd(inv.amount_dzd)}</p>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">{tr("القيمة الحالية")}</p>
            <p className="font-semibold tabular-nums">{formatDzd(v)}</p>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">{tr("المضاعف")}</p>
            <p className="font-semibold tabular-nums">{fmtMultiple(v / inv.amount_dzd)}</p>
          </div>
          <div className="rounded-md border p-2">
            <p className="text-xs text-muted-foreground">{tr("منذ آخر متابعة")}</p>
            <p className="font-semibold tabular-nums">
              {tr("{{v0}} يوماً", { v0: daysSinceFollowUp(inv) })}
            </p>
          </div>
        </div>

        {chart.length >= 2 ? (
          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="text-sm">{tr("تطور رقم الأعمال والخزينة (دج)")}</CardTitle>
            </CardHeader>
            <CardContent className="h-56" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickFormatter={(n: number) => `${(n / 1_000_000).toFixed(1)}M`}
                    width={48}
                  />
                  <Tooltip formatter={(n: number) => formatDzd(n)} />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    name={tr("رقم الأعمال")}
                    stroke="#2563eb"
                    strokeWidth={2}
                    dot
                  />
                  <Line
                    type="monotone"
                    dataKey="cash"
                    name={tr("الخزينة")}
                    stroke="#059669"
                    strokeWidth={2}
                    dot
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">
            {tr("سجّل متابعتين على الأقل لرؤية تطور رقم الأعمال والخزينة.")}
          </p>
        )}

        <div className="rounded-md border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">{tr("الفترة")}</TableHead>
                <TableHead className="text-start">{tr("رقم الأعمال")}</TableHead>
                <TableHead className="text-start">EBITDA</TableHead>
                <TableHead className="text-start">{tr("الخزينة")}</TableHead>
                <TableHead className="text-start">{tr("العمال")}</TableHead>
                <TableHead className="text-start">{tr("التقييم")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {inv.updates.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {tr("لا توجد متابعات بعد.")}
                  </TableCell>
                </TableRow>
              )}
              {[...inv.updates].reverse().map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="text-sm">
                    {formatDate(u.period_end)}
                    {u.note && (
                      <span className="block text-xs text-muted-foreground">{u.note}</span>
                    )}
                  </TableCell>
                  <TableCell className="tabular-nums">{formatDzd(u.revenue_dzd)}</TableCell>
                  <TableCell className="tabular-nums">{formatDzd(u.ebitda_dzd)}</TableCell>
                  <TableCell className="tabular-nums">{formatDzd(u.cash_dzd)}</TableCell>
                  <TableCell className="tabular-nums">{u.employees ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={HEALTH[u.health].cls}>
                      {HEALTH[u.health].label}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={tr("حذف المتابعة")}
                      onClick={() => removeUpdate.mutate(u.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {inv.status === "active" && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{tr("تسجيل متابعة جديدة")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="up-period">{tr("نهاية الفترة")}</Label>
                  <Input
                    id="up-period"
                    type="date"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="up-rev">{tr("رقم الأعمال (دج)")}</Label>
                  <Input
                    id="up-rev"
                    inputMode="numeric"
                    value={revenue}
                    onChange={(e) => setRevenue(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="up-ebitda">{tr("EBITDA (دج)")}</Label>
                  <Input
                    id="up-ebitda"
                    inputMode="numeric"
                    value={ebitda}
                    onChange={(e) => setEbitda(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="up-cash">{tr("الخزينة (دج)")}</Label>
                  <Input
                    id="up-cash"
                    inputMode="numeric"
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="up-emp">{tr("عدد العمال")}</Label>
                  <Input
                    id="up-emp"
                    inputMode="numeric"
                    value={employees}
                    onChange={(e) => setEmployees(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{tr("تقييمك للوضعية")}</Label>
                  <Select value={health} onValueChange={(h) => setHealth(h as typeof health)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(HEALTH).map(([k, h]) => (
                        <SelectItem key={k} value={k}>
                          {h.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={tr("أبرز ما حدث في الفترة: زبون جديد، تأخر في التسليم، تمويل…")}
              />
              <Button onClick={() => add.mutate()} disabled={add.isPending}>
                {tr("تسجيل المتابعة")}
              </Button>
            </CardContent>
          </Card>
        )}

        <DialogFooter className="gap-2 sm:justify-start">
          <Button variant="outline" onClick={() => setEditing(true)}>
            {tr("تعديل الاستثمار والتقييم")}
          </Button>
          <Button variant="ghost" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4 me-1 text-destructive" /> {tr("حذف من المحفظة")}
          </Button>
        </DialogFooter>

        <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-start">
                {tr("حذف «{{v0}}» من المحفظة؟", { v0: inv.company_name })}
              </AlertDialogTitle>
              <AlertDialogDescription className="text-start">
                {tr(
                  "يُحذف الاستثمار وكل متابعاته نهائياً. لتسجيل بيع الحصة، غيّر الحالة إلى «تم الخروج» بدلاً من الحذف.",
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="gap-2">
              <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => remove.mutate()}
              >
                {tr("حذف الاستثمار")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
