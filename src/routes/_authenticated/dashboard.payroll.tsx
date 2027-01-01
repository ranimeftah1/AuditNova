import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, FileSpreadsheet, Loader2, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { Field } from "@/components/Field";
import type { Company } from "@/components/invoices/model";
import { NumberInput } from "@/components/memo/NumberInput";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { Tables } from "@/integrations/supabase/types";
import { useOwnerArg } from "@/lib/acting-client";
import { loadXlsx } from "@/lib/browser-libs";
import { dz, num } from "@/lib/dz";
import { useCompany } from "@/lib/use-company";
import { fmtMonth } from "@/lib/format-time";
import {
  copyPayrollMonth,
  deletePayrollSlip,
  getMockPayrollData,
  listPayrollSlips,
  upsertPayrollSlip,
} from "@/lib/tax.functions";
import { calcPayrollLine, roundDzd } from "@/lib/tax/calculations";
import { exportPayrollPdf } from "@/lib/tax/export-payroll-pdf";
import { isTrainingMode } from "@/lib/training-mode";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { useTrainingStart } from "@/lib/student/use-training-start";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/payroll")({
  head: () => ({
    meta: [{ title: tr("كشوف الأجور — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: PayrollPage,
});

type Slip = Tables<"payroll_slips">;
type Form = {
  id?: string;
  employee_name: string;
  matricule: string;
  job_title: string;
  hire_date: string;
  days_worked: number;
  gross_salary: number;
};
const EMPTY: Form = {
  employee_name: "",
  matricule: "",
  job_title: "",
  hire_date: "",
  days_worked: 26,
  gross_salary: 0,
};
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const totalsOf = (slips: Slip[]) => {
  const sum = (k: "gross_salary" | "cnas_employee" | "cnas_employer" | "irg" | "net_salary") =>
    roundDzd(slips.reduce((s, x) => s + Number(x[k]), 0));
  return {
    gross: sum("gross_salary"),
    employee: sum("cnas_employee"),
    employer: sum("cnas_employer"),
    irg: sum("irg"),
    net: sum("net_salary"),
  };
};

function PayrollPage() {
  const qc = useQueryClient();
  const ownerArg = useOwnerArg();
  const owner = ownerArg.ownerId ?? "me";
  const listFn = useTypedServerFn(listPayrollSlips);
  const copyFn = useTypedServerFn(copyPayrollMonth);
  const removeFn = useTypedServerFn(deletePayrollSlip);
  const exampleFn = useTypedServerFn(getMockPayrollData);
  const now = new Date(Date.now() + 3_600_000);
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  useTrainingStart((y, m) => {
    setYear(y);
    setMonth(m);
  });
  const [form, setForm] = useState<Form | null>(null);
  const [removing, setRemoving] = useState<Slip | null>(null);

  const { data, error } = useQuery({
    queryKey: ["payroll-slips", owner, year, month],
    queryFn: () => listFn({ year, month, ...ownerArg }),
  });
  const company = useCompany();

  const refresh = () => {
    for (const key of ["payroll-slips", "g50-month", "scf-books", "closing-check"]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };
  const failed = (e: Error) => toast.error(tr(e.message));
  const copy = useMutation({
    mutationFn: () => copyFn({ year, month, ...ownerArg }),
    onSuccess: ({ copied }) => {
      toast.success(tr("نُسخت {{v0}} كشوف. راجع الأجور إن تغيّر شيء.", { v0: copied }));
      refresh();
    },
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id, ...ownerArg }),
    onSuccess: () => {
      toast.success(tr("حُذف الكشف وحُدّث قيد أجور الشهر"));
      setRemoving(null);
      refresh();
    },
    onError: failed,
  });
  const example = useMutation({
    mutationFn: () => exampleFn(),
    onSuccess: ({ mock }) =>
      setForm({
        employee_name: mock.employee_name,
        matricule: mock.matricule,
        job_title: mock.job_title,
        hire_date: mock.hire_date,
        days_worked: mock.days_worked,
        gross_salary: mock.gross_salary,
      }),
    onError: failed,
  });

  const slips = data?.slips ?? [];
  const t = totalsOf(slips);
  const print = (s: Slip) =>
    exportPayrollPdf(
      {
        ...calcPayrollLine({
          employeeName: s.employee_name,
          matricule: s.matricule ?? undefined,
          grossSalary: Number(s.gross_salary),
          daysWorked: s.days_worked ?? undefined,
        }),
        year: s.period_year,
        month: s.period_month,
        job: s.job_title,
        hiredOn: s.hire_date,
      },
      company,
    );

  const actions = (s: Slip) => (
    <>
      <Button
        size="icon"
        variant="ghost"
        aria-label={tr("اطبع كشف {{v0}}", { v0: s.employee_name })}
        onClick={() => print(s)}
      >
        <Printer aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={tr("عدّل كشف {{v0}}", { v0: s.employee_name })}
        onClick={() => {
          setForm({
            id: s.id,
            employee_name: s.employee_name,
            matricule: s.matricule ?? "",
            job_title: s.job_title ?? "",
            hire_date: s.hire_date ?? "",
            days_worked: s.days_worked ?? 26,
            gross_salary: Number(s.gross_salary),
          });
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      >
        <Pencil aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label={tr("احذف كشف {{v0}}", { v0: s.employee_name })}
        onClick={() => setRemoving(s)}
      >
        <Trash2 aria-hidden />
      </Button>
    </>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("كشوف الأجور")}</h1>
          <p className="text-muted-foreground">
            {tr("CNAS وIRG محسوبان، والمجموع يدخل وحده في G50 الشهر وفي المحاسبة.")}
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={String(month)} onValueChange={(v) => v && setMonth(Number(v))}>
            <SelectTrigger aria-label={tr("الشهر")} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m) => (
                <SelectItem key={m} value={String(m)}>
                  {fmtMonth(year, m).replace(/\s*\d{4}\s*/, "")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => v && setYear(Number(v))}>
            <SelectTrigger aria-label={tr("السنة")} className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[1, 0, -1, -2, -3].map((d) => {
                const y = now.getUTCFullYear() + d;
                return (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </div>

      {form ? (
        <SlipForm
          key={form.id ?? "new"}
          start={form}
          year={year}
          month={month}
          company={company}
          taken={slips.filter((s) => s.id !== form.id).map((s) => s.employee_name)}
          close={() => setForm(null)}
          saved={() => {
            setForm(null);
            refresh();
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button disabled={!data} onClick={() => setForm(EMPTY)}>
            <Plus aria-hidden /> {tr("كشف جديد")}
          </Button>
          {data?.previous && (
            <Button variant="outline" disabled={copy.isPending} onClick={() => copy.mutate()}>
              {copy.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Copy aria-hidden />
              )}
              {tr("انسخ {{v0}} كشوف من {{v1}}", {
                v0: data.previous.count,
                v1: fmtMonth(data.previous.year, data.previous.month),
              })}
            </Button>
          )}
          {slips.length > 0 ? (
            <Button
              variant="outline"
              onClick={() => void exportRegister(slips, company?.legal_name ?? "", year, month)}
            >
              <FileSpreadsheet aria-hidden /> {tr("دفتر الأجور Excel")}
            </Button>
          ) : (
            <Button variant="outline" disabled={example.isPending} onClick={() => example.mutate()}>
              {tr("جرّب بمثال")}
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {tr((error as Error).message)}
        </p>
      )}
      {!data && !error && <Skeleton className="h-64 w-full rounded-xl" />}
      {data && slips.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {tr("لا كشوف في {{v0}}.", { v0: fmtMonth(year, month) })}
        </p>
      )}
      {slips.length > 0 && (
        <>
          <ul className="rounded-xl border bg-card sm:hidden">
            {slips.map((s) => (
              <li key={s.id} className="border-t p-4 first:border-t-0">
                <p className="font-semibold">
                  <bdi>{s.employee_name}</bdi>
                </p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {tr("الخام {{v0}} دج", { v0: dz(Number(s.gross_salary)) })}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-semibold tabular-nums">
                    {tr("الصافي {{v0}} دج", { v0: dz(Number(s.net_salary)) })}
                  </p>
                  <div className="whitespace-nowrap">{actions(s)}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto rounded-xl border bg-card sm:block">
            <table className="w-full min-w-[44rem] tabular-nums">
              <thead className="text-sm text-muted-foreground">
                <tr>
                  {["العامل", "الخام", "CNAS 9%", "IRG", "الصافي", "CNAS 26%"].map((h, i) => (
                    <th
                      key={h}
                      scope="col"
                      className={i ? "p-3 text-end font-medium" : "p-3 text-start font-medium"}
                    >
                      {tr(h)}
                    </th>
                  ))}
                  <th scope="col">
                    <span className="sr-only">{tr("إجراءات")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {slips.map((s) => (
                  <tr key={s.id} className="border-t">
                    <th scope="row" className="p-3 text-start font-semibold">
                      <bdi>{s.employee_name}</bdi>
                      {s.job_title && (
                        <span className="block text-sm font-normal text-muted-foreground">
                          <bdi>{s.job_title}</bdi>
                        </span>
                      )}
                    </th>
                    <Money n={s.gross_salary} />
                    <Money n={s.cnas_employee} />
                    <Money n={s.irg} />
                    <Money n={s.net_salary} strong />
                    <Money n={s.cnas_employer} />
                    <td className="p-2 text-end whitespace-nowrap">{actions(s)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <th scope="row" className="p-3 text-start">
                    {tr("المجموع")}
                  </th>
                  {[t.gross, t.employee, t.irg, t.net, t.employer].map((n, i) => (
                    <Money key={i} n={n} strong />
                  ))}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p>
            {tr(
              "تدفع هذا الشهر: {{v0}} دج للعمال، و{{v1}} دج لصندوق CNAS، و{{v2}} دج IRG مع G50. كلفة الأجور كلها {{v3}} دج.",
              {
                v0: dz(t.net),
                v1: dz(roundDzd(t.employee + t.employer)),
                v2: dz(t.irg),
                v3: dz(roundDzd(t.gross + t.employer)),
              },
            )}
          </p>
        </>
      )}

      <AlertDialog open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-start">
              {tr("حذف كشف {{v0}}؟", { v0: removing?.employee_name })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start">
              {tr("يُعاد حساب قيد أجور {{v0}} دونه.", { v0: fmtMonth(year, month) })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("أبقِه")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (removing) remove.mutate(removing.id);
              }}
            >
              {tr("احذف الكشف")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Money({ n, strong }: { n: number | string; strong?: boolean }) {
  return (
    <td className={strong ? "p-3 text-end font-semibold" : "p-3 text-end"}>
      <bdi dir="ltr">{num(Number(n))}</bdi>
    </td>
  );
}

function SlipForm({
  start,
  year,
  month,
  company,
  taken,
  close,
  saved,
}: {
  start: Form;
  year: number;
  month: number;
  company: Company;
  taken: string[];
  close: () => void;
  saved: () => void;
}) {
  const ownerArg = useOwnerArg();
  const saveFn = useTypedServerFn(upsertPayrollSlip);
  const [f, setF] = useState(start);
  const [asked, setAsked] = useState(false);
  const patch = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const name = f.employee_name.trim();
  const errors = {
    name:
      (!name && tr("اكتب اسم العامل.")) ||
      (taken.includes(name) && tr("لهذا العامل كشف في هذا الشهر. عدّله بدل أن تضيف آخر.")),
    gross: f.gross_salary <= 0 && tr("اكتب الأجر الخام."),
  };
  const c = calcPayrollLine({ employeeName: name || "—", grossSalary: f.gross_salary });
  const save = useMutation({
    mutationFn: () =>
      saveFn({
        id: f.id,
        period_year: year,
        period_month: month,
        employee_name: name,
        matricule: f.matricule.trim() || null,
        job_title: f.job_title.trim() || null,
        hire_date: f.hire_date || null,
        days_worked: f.days_worked,
        gross_salary: f.gross_salary,
        employer_name: company?.legal_name ?? null,
        employer_nif: company?.nif ?? null,
        employer_address: company?.address ?? null,
        ...ownerArg,
      }),
    onSuccess: () => {
      toast.success(tr("حُفظ كشف الأجر وحُدّث قيد أجور الشهر"));
      saved();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setAsked(true);
        if (!errors.name && !errors.gross) return save.mutate();
        document.getElementById(errors.name ? "worker" : "gross")?.focus();
      }}
      className="space-y-5 rounded-xl border bg-card p-5"
    >
      <h2 className="text-lg font-bold">
        {f.id
          ? tr("كشف {{v0}}، {{v1}}", { v0: start.employee_name, v1: fmtMonth(year, month) })
          : tr("كشف جديد لشهر {{v0}}", { v0: fmtMonth(year, month) })}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id="worker" label={tr("اسم العامل")} error={asked && errors.name}>
          <Input
            id="worker"
            dir="auto"
            maxLength={120}
            aria-invalid={asked && Boolean(errors.name)}
            value={f.employee_name}
            onChange={(e) => patch({ employee_name: e.target.value })}
          />
        </Field>
        <Field id="job" label={tr("المنصب")}>
          <Input
            id="job"
            dir="auto"
            maxLength={120}
            value={f.job_title}
            onChange={(e) => patch({ job_title: e.target.value })}
          />
        </Field>
        <Field id="matricule" label={tr("رقم التسجيل")}>
          <Input
            id="matricule"
            dir="ltr"
            maxLength={50}
            value={f.matricule}
            onChange={(e) => patch({ matricule: e.target.value })}
          />
        </Field>
        <Field id="gross" label={tr("الأجر الخام (دج)")} error={asked && errors.gross}>
          <NumberInput
            id="gross"
            aria-invalid={asked && Boolean(errors.gross)}
            value={f.gross_salary}
            onChange={(gross_salary) => patch({ gross_salary })}
          />
        </Field>
        <Field id="days" label={tr("أيام العمل")}>
          <NumberInput
            id="days"
            max={31}
            value={f.days_worked}
            onChange={(n) => patch({ days_worked: Math.round(n) })}
          />
        </Field>
        <Field id="hired" label={tr("تاريخ التوظيف")}>
          <Input
            id="hired"
            type="date"
            value={f.hire_date}
            onChange={(e) => patch({ hire_date: e.target.value })}
          />
        </Field>
      </div>
      {f.gross_salary > 0 && (
        <p className="tabular-nums">
          {tr("CNAS {{v0}} دج، وIRG {{v1}} دج، والصافي", {
            v0: dz(c.cnasEmployee),
            v1: dz(c.irg),
          })}{" "}
          <strong>{tr("{{v0}} دج", { v0: dz(c.netSalary) })}</strong>
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {tr("احفظ الكشف")}
        </Button>
        <Button type="button" variant="ghost" onClick={close}>
          {tr("إلغاء")}
        </Button>
      </div>
    </form>
  );
}

/** The pay register of a month, for the accountant and the archives. */
async function exportRegister(slips: Slip[], company: string, year: number, month: number) {
  const XLSX = await loadXlsx();
  const t = totalsOf(slips);
  const period = `${String(month).padStart(2, "0")}/${year}`;
  const rows: (string | number)[][] = [
    ...(isTrainingMode() ? [["تدريب — SPÉCIMEN"]] : []),
    ["Livre de paie", period],
    [company],
    [],
    ["Matricule", "Nom", "Poste", "Jours", "Brut", "CNAS 9%", "IRG", "Net", "CNAS 26%"],
    ...slips.map((s) => [
      s.matricule ?? "",
      s.employee_name,
      s.job_title ?? "",
      s.days_worked ?? "",
      Number(s.gross_salary),
      Number(s.cnas_employee),
      Number(s.irg),
      Number(s.net_salary),
      Number(s.cnas_employer),
    ]),
    ["", "Total", "", "", t.gross, t.employee, t.irg, t.net, t.employer],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [12, 28, 24, 8, 14, 14, 14, 14, 14].map((wch) => ({ wch }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Paie");
  XLSX.writeFile(wb, `Livre_de_paie_${year}-${String(month).padStart(2, "0")}.xlsx`);
}
