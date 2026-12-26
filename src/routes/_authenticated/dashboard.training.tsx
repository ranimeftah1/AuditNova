import { useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Circle, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { ensureStudentAccount } from "@/lib/academic-access";
import { fmtDate } from "@/lib/format-time";
import { resetTraining, trainingState } from "@/lib/practice.functions";
import {
  TRAINING_COMPANY,
  TRAINING_STOCK,
  trainingAnswers,
  TRAINING_INVOICES,
  TRAINING_SLIPS,
  totalsOf,
  type TaskState,
  type TrainingInvoice,
} from "@/lib/student/training";
import { dz } from "@/lib/dz";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/training")({
  beforeLoad: ensureStudentAccount,
  head: () => ({
    meta: [{ title: tr("المؤسسة التدريبية — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: TrainingPage,
});

const KEY = ["training-state"];

function TrainingPage() {
  const qc = useQueryClient();
  const stateFn = useTypedServerFn(trainingState);
  const resetFn = useTypedServerFn(resetTraining);
  const [confirming, setConfirming] = useState(false);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: KEY,
    queryFn: () => stateFn(),
    // The records are typed on other pages: always read them again on the way back.
    staleTime: 0,
  });
  const reset = useMutation({
    mutationFn: () => resetFn(),
    onSuccess: async () => {
      setConfirming(false);
      // Every page of the tools shows these records.
      await qc.invalidateQueries();
      toast.success(tr("المؤسسة التدريبية فارغة من جديد"));
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const tasks = data?.tasks ?? [];
  const of = (id: string) => tasks.find((t) => t.id === id);
  const done = tasks.filter((t) => t.state === "done").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold">{tr("المؤسسة التدريبية")}</h1>
          <p className="mt-1 text-muted-foreground">
            {tr(
              "أنت محاسب «{{v0}}» لشهر مارس 2026. سجّل وثائق الشهر بنفس الأدوات التي تستعملها المؤسسات، ثم صرّح وتحقق.",
              { v0: tr(TRAINING_COMPANY) },
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button disabled={isFetching} onClick={() => void refetch()}>
            {isFetching ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <RefreshCw aria-hidden />
            )}
            {tr("تحقق من عملي")}
          </Button>
          <Button variant="outline" onClick={() => setConfirming(true)}>
            {tr("ابدأ من الصفر")}
          </Button>
        </div>
      </header>

      {isError ? (
        <div role="alert" className="space-y-3">
          <p>{tr("تعذّر التحميل. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
          <Button onClick={() => void refetch()}>{tr("حاول مرة أخرى")}</Button>
        </div>
      ) : !data ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : (
        <>
          <div role="status" className="rounded-2xl border bg-card p-4">
            <p className="font-semibold">
              {done === tasks.length
                ? tr("أنهيت الشهر: كل الوثائق مسجلة والتصريح صحيح.")
                : tr("{{v0}} من {{v1}} مهام صحيحة", { v0: done, v1: tasks.length })}
            </p>
            <span className="mt-2 flex gap-1" aria-hidden>
              {tasks.map((t) => (
                <span
                  key={t.id}
                  className={cn(
                    "h-2 flex-1 rounded-full",
                    t.state === "done"
                      ? "bg-success"
                      : t.state === "wrong"
                        ? "bg-warning"
                        : "bg-muted-foreground/20",
                  )}
                />
              ))}
            </span>
          </div>

          <Stage number={1} title={tr("سجّل الفواتير الأربع")} to="/dashboard/invoices">
            <ul className="grid gap-4 md:grid-cols-2">
              {TRAINING_INVOICES.map((i) => (
                <li key={i.id} className="space-y-2">
                  <Paper invoice={i} />
                  <State task={of(i.id)} />
                </li>
              ))}
            </ul>
          </Stage>

          <Stage number={2} title={tr("أنشئ كشفي الأجر")} to="/dashboard/payroll">
            <ul className="grid gap-4 md:grid-cols-2">
              {TRAINING_SLIPS.map((s) => (
                <li key={s.id} className="space-y-2">
                  <div className="rounded-lg border bg-background p-4">
                    <p className="font-semibold">{tr("أجر شهر مارس 2026")}</p>
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                      <dt className="text-muted-foreground">{tr("العامل")}</dt>
                      <dd>{tr(s.name)}</dd>
                      <dt className="text-muted-foreground">{tr("المنصب")}</dt>
                      <dd>{tr(s.job)}</dd>
                      <dt className="text-muted-foreground">{tr("الأجر الخام")}</dt>
                      <dd>{tr("{{v0}} دج", { v0: dz(s.gross) })}</dd>
                    </dl>
                  </div>
                  <State task={of(s.id)} />
                </li>
              ))}
            </ul>
          </Stage>

          <Stage number={3} title={tr("احفظ تصريح G50 لشهر مارس")} to="/dashboard/g50">
            <p>
              {tr(
                "اختر الفترة 2026 / مارس. تُجلب الأسطر من فواتيرك وكشوفك. لا يوجد رصيد TVA سابق ولا تسبيق IBS.",
              )}
            </p>
            <State task={of("g50")} />
          </Stage>

          <Stage number={4} title={tr("اقرأ ميزان المراجعة")} to="/dashboard/scf">
            <p>
              {tr(
                "القيود كُتبت من الفواتير. تأكد أن رصيد الزبائن ح/411 يساوي مبيعاتك TTC، ورصيد الموردين ح/401 يساوي مشترياتك TTC.",
              )}
            </p>
            <State task={of("balance")} />
          </Stage>

          <Stage number={5} title={tr("اجرد المخزون وأقفل الشهر")} to="/dashboard/scf">
            <p>
              {tr(
                "في 31 مارس بقيت في المخزن {{v0}} كرتونة من الأواني، اشتريت الواحدة بـ {{v1}} دج. اكتب قيمتها في «إقفال الشهر» ثم أقفل مارس: تصبح بقية المشتريات تكلفة ما بعته.",
                { v0: TRAINING_STOCK.quantity, v1: dz(TRAINING_STOCK.unitPrice) },
              )}
            </p>
            {of("closing")?.state === "done" && (
              <p>
                {tr("النتيجة قبل الضريبة في «النتيجة والميزانية»: {{v0}} دج.", {
                  v0: dz(trainingAnswers().result),
                })}
              </p>
            )}
            <State task={of("closing")} />
          </Stage>
        </>
      )}

      <AlertDialog open={confirming} onOpenChange={(o) => !reset.isPending && setConfirming(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("تبدأ من الصفر؟")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr(
                "تُحذف كل الفواتير وكشوف الأجر وتصاريح G50 والقيود المسجلة في حسابك. لا يمكن استرجاعها.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reset.isPending}>{tr("احتفظ بعملي")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={reset.isPending}
              onClick={(e) => {
                e.preventDefault();
                reset.mutate();
              }}
            >
              {reset.isPending && <Loader2 className="animate-spin" aria-hidden />}
              {tr("احذف السجلات")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stage({
  number,
  title,
  to,
  children,
}: {
  number: number;
  title: string;
  to: "/dashboard/invoices" | "/dashboard/payroll" | "/dashboard/g50" | "/dashboard/scf";
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          <span className="me-2 text-muted-foreground tabular-nums">{number}</span>
          {title}
        </h2>
        <Button asChild size="sm" variant="outline">
          <Link to={to}>{tr("افتح الأداة")}</Link>
        </Button>
      </div>
      {children}
    </section>
  );
}

function State({ task }: { task: TaskState | undefined }) {
  if (!task) return null;
  if (task.state === "done") {
    return (
      <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
        <Check className="h-4 w-4" aria-hidden /> {tr("صحيح")}
      </p>
    );
  }
  if (task.state === "wrong") {
    return (
      <p className="flex items-start gap-1.5 text-sm">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
        {tr(task.hint)}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Circle className="h-4 w-4" aria-hidden /> {tr("لم يُسجَّل بعد")}
    </p>
  );
}

/** An invoice as it would arrive on the accountant's desk. */
function Paper({ invoice }: { invoice: TrainingInvoice }) {
  const t = totalsOf(invoice);
  const us = tr(TRAINING_COMPANY);
  const them = tr(invoice.party);
  const row = (label: string, value: string, strong = false) => (
    <div className={cn("flex justify-between gap-4", strong && "border-t pt-1 font-semibold")}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <article className="rounded-lg border bg-background p-4 text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">
          {tr("فاتورة رقم")} <bdi>{invoice.number}</bdi>
        </h3>
        <time dateTime={invoice.date} className="text-muted-foreground">
          {fmtDate(`${invoice.date}T12:00:00`)}
        </time>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">{tr("البائع")}</dt>
        <dd>{invoice.type === "sale" ? us : them}</dd>
        <dt className="text-muted-foreground">{tr("المشتري")}</dt>
        <dd>{invoice.type === "sale" ? them : us}</dd>
      </dl>
      <p className="mt-3 border-y py-2">
        {tr(invoice.line)}
        <span className="block text-muted-foreground">
          {tr("{{v0}} × {{v1}} دج", { v0: invoice.quantity, v1: dz(invoice.unitPrice) })}
        </span>
      </p>
      <dl className="mt-2 space-y-1">
        {row(tr("المبلغ خارج الرسم (HT)"), dz(t.totalHt))}
        {row("TVA", dz(t.totalTva))}
        {row(tr("المبلغ الإجمالي (TTC)"), dz(t.totalTtc), true)}
      </dl>
    </article>
  );
}
