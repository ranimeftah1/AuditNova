import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Circle, CircleDot, ExternalLink, FileText, Loader2, Printer } from "lucide-react";
import { ProjectCard } from "@/components/memo/ProjectCard";
import { SaveNote } from "@/components/memo/SaveNote";
import { CoverCard, DatesCard } from "@/components/student/StudentCards";
import { SupervisorCard, useSupervisors } from "@/components/student/SupervisorCard";
import { useMemoComments } from "@/components/memo/ChapterComments";
import { useStudentFile } from "@/components/student/student-context";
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
import { Checkbox } from "@/components/ui/checkbox";
import { graduateToCompany } from "@/lib/student.functions";
import { PATHS, type Step } from "@/lib/student/paths";
import { pathProgress, stepDone } from "@/lib/student/progress";
import { clearAccountCache } from "@/lib/session";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

/** Where a step is done inside the platform. */
export function StepLink({ step, children }: { step: Step; children: React.ReactNode }) {
  if (step.chapter) {
    return (
      <Link to="/dashboard/cde/$module" params={{ module: step.chapter }}>
        {children}
      </Link>
    );
  }
  return (
    <Link to="/dashboard/graduation/$tool" params={{ tool: step.tool ?? "" }}>
      {children}
    </Link>
  );
}

function StepRow({
  step,
  supervised,
  comments,
}: {
  step: Step;
  supervised: boolean;
  comments: number;
}) {
  const store = useStudentFile();
  const { journey } = store.file;
  const { done, part } = stepDone(step, store.progress, supervised);
  const [starting, setStarting] = useState(false);
  const automatic = Boolean(step.chapter || step.tool || (step.supervisor && supervised));

  const tick = (on: boolean) =>
    store.setJourney({
      stepsDone: on
        ? [...journey.stepsDone, step.id]
        : journey.stepsDone.filter((id) => id !== step.id),
    });

  return (
    <li className="flex gap-3 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center">
        {step.start ? (
          <FileText className="h-5 w-5 text-primary" aria-hidden />
        ) : automatic ? (
          done ? (
            <Check className="h-5 w-5 text-success" aria-label={tr("مكتمل")} />
          ) : part && part.done > 0 ? (
            <CircleDot className="h-5 w-5 text-primary" aria-label={tr("قيد العمل")} />
          ) : (
            <Circle className="h-5 w-5 text-muted-foreground/50" aria-label={tr("لم يبدأ بعد")} />
          )
        ) : (
          <Checkbox
            id={`step-${step.id}`}
            checked={done}
            onCheckedChange={(v) => tick(v === true)}
            className="h-5 w-5"
          />
        )}
      </span>
      <div className="min-w-0 flex-1">
        {automatic || step.start ? (
          <p className={cn("font-semibold", done && "text-muted-foreground")}>{tr(step.title)}</p>
        ) : (
          <label
            htmlFor={`step-${step.id}`}
            className={cn("block cursor-pointer font-semibold", done && "text-muted-foreground")}
          >
            {tr(step.title)}
          </label>
        )}
        <p className="mt-0.5 text-sm text-muted-foreground">{tr(step.detail)}</p>
        {step.papers && (
          <ul className="mt-2 list-disc space-y-0.5 ps-5 text-sm">
            {step.papers.map((p) => (
              <li key={p}>{tr(p)}</li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {(step.chapter || step.tool) && (
            <Button asChild size="sm" variant={part?.done ? "outline" : "default"}>
              <StepLink step={step}>{part?.done ? tr("تابع") : tr("ابدأ")}</StepLink>
            </Button>
          )}
          {part && !done && part.done > 0 && (
            <span className="text-muted-foreground">
              {tr("{{v0}} من {{v1}}", { v0: part.done, v1: part.total })}
            </span>
          )}
          {comments > 0 && (
            <span className="font-medium text-primary">
              {comments === 1
                ? tr("ملاحظة من المشرف")
                : tr("{{v0}} ملاحظات من المشرف", { v0: comments })}
            </span>
          )}
          {step.supervisor && !supervised && (
            <a href="#supervisor" className="font-semibold text-primary underline">
              {tr("ادعُ مشرفاً")}
            </a>
          )}
          {step.site && (
            <a
              href={step.site.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary underline"
            >
              {step.site.name} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
          {step.start && (
            <Button size="sm" variant="outline" onClick={() => setStarting(true)}>
              {tr("حوّل حسابي")}
            </Button>
          )}
        </div>
      </div>
      {starting && <StartCompany onClose={() => setStarting(false)} />}
    </li>
  );
}

/** The last step: the student account becomes a company account. */
function StartCompany({ onClose }: { onClose: () => void }) {
  const { file } = useStudentFile();
  const [as, setAs] = useState<"micro" | "startup">(
    file.journey.path === "micro" ? "micro" : "startup",
  );
  const startFn = useTypedServerFn(graduateToCompany);
  const start = useMutation({
    mutationFn: () => startFn({ as }),
    onSuccess: () => {
      clearAccountCache();
      window.location.assign("/dashboard");
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const kinds = { micro: "مؤسسة مصغّرة", startup: "مؤسسة ناشئة" } as const;
  return (
    <AlertDialog open onOpenChange={(open) => !open && !start.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{tr("تحويل حسابك إلى حساب مؤسسة")}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p>
                {tr(
                  "تنتقل معك مذكرتك ورسائلك وغرفك. وتُفتح لك الفواتير والأجور والتصريحات والمحاسب.",
                )}
              </p>
              <p>
                {tr(
                  "تُحذف سجلات المؤسسة التدريبية حتى لا تختلط بحساباتك الحقيقية، وتختفي الدورات من قائمتك.",
                )}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">{tr("نوع المؤسسة")}</legend>
          {(Object.keys(kinds) as (keyof typeof kinds)[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="kind" checked={as === k} onChange={() => setAs(k)} />
              {tr(kinds[k])}
            </label>
          ))}
        </fieldset>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={start.isPending}>{tr("ليس الآن")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={start.isPending}
            onClick={(e) => {
              e.preventDefault();
              start.mutate();
            }}
          >
            {start.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {tr("حوّل حسابي")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PathHub({ onChange }: { onChange: () => void }) {
  const store = useStudentFile();
  const { journey, memo } = store.file;
  const { supervised } = useSupervisors();
  const { data: comments } = useMemoComments();
  const path = journey.path!;
  const info = PATHS[path];
  const { done, total, next } = pathProgress(store.progress, supervised);
  const open = (id: string | undefined) =>
    (comments ?? []).filter((c) => c.chapter === id && !c.mine && !c.resolved_at).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr("مسار التخرج")}</h1>
          <p className="mt-1 text-muted-foreground">
            {tr(info.name)}
            <button
              type="button"
              onClick={onChange}
              className="ms-3 font-semibold text-primary underline"
            >
              {tr("غيّر المسار")}
            </button>
          </p>
        </div>
        <SaveNote state={store.saveState} onRetry={store.saveNow} />
      </header>

      <ProjectCard
        project={memo.project}
        onSave={store.saveProject}
        words={path === "academic" ? "research" : "project"}
      >
        <div className="space-y-4">
          <div>
            <div
              role="progressbar"
              aria-label={tr("تقدّم المسار")}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              className="h-2 overflow-hidden rounded-full bg-white/20"
            >
              <span
                className="block h-full rounded-full bg-emerald-400"
                style={{ width: `${(done / total) * 100}%` }}
              />
            </div>
            <p className="mt-2 text-sm opacity-90">
              {tr("{{v0}} من {{v1}} خطوة", { v0: done, v1: total })}
              {next && <> — {tr("الخطوة القادمة: {{v0}}", { v0: tr(next.title) })}</>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {next && (next.chapter || next.tool) && (
              <Button
                asChild
                className="bg-white text-slate-900 hover:bg-white/90 focus-visible:ring-white"
              >
                <StepLink step={next}>{tr("تابع: {{v0}}", { v0: tr(next.title) })}</StepLink>
              </Button>
            )}
            <Button
              variant="outline"
              className="border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit focus-visible:ring-white"
              onClick={() =>
                void import("@/components/student/print-file").then((m) =>
                  m.printStudentFile(store.file),
                )
              }
            >
              <Printer aria-hidden /> {tr("اطبع الملف كاملاً")}
            </Button>
          </div>
        </div>
      </ProjectCard>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <ol className="space-y-5">
          {info.stages.map((stage, i) => (
            <li key={stage.title} className="rounded-2xl border bg-card p-5">
              <h2 className="mb-4 text-lg font-bold">
                <span className="me-2 text-muted-foreground tabular-nums">{i + 1}</span>
                {tr(stage.title)}
              </h2>
              <ul>
                {stage.steps.map((step) => (
                  <StepRow
                    key={step.id}
                    step={step}
                    supervised={supervised}
                    comments={open(step.chapter ?? step.tool)}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <aside className="space-y-4">
          <DatesCard />
          <SupervisorCard />
          <CoverCard />
        </aside>
      </div>
    </div>
  );
}
