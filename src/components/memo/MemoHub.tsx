import { Link } from "@tanstack/react-router";
import { Check, Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { chapterFigure, ChapterPreview } from "@/components/memo/ChapterPreview";
import { SHORT_NAMES } from "@/components/memo/chapters";
import { useProjectMemo } from "@/components/memo/memo-context";
import { ProjectCard } from "@/components/memo/ProjectCard";
import { SupervisorCard } from "@/components/student/SupervisorCard";
import { MEMO_CHAPTERS } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** The memo seen whole: the project, how far it has come, and its six chapters. */
export function MemoHub() {
  const { t } = useTranslation();
  const { memo, progress, saveProject } = useProjectMemo();
  const all = MEMO_CHAPTERS.map((c) => progress[c]);
  const done = all.reduce((s, p) => s + p.done, 0);
  const total = all.reduce((s, p) => s + p.total, 0);
  const next = MEMO_CHAPTERS.find((c) => progress[c].done < progress[c].total);
  const light =
    "border-white/40 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit focus-visible:ring-white";

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">{tr("مذكرة المشروع")}</h1>
        <p className="mt-1 text-muted-foreground">
          {tr("ستة فصول تكتبها هنا، وتطبعها ملفاً واحداً لمركز تطوير المقاولاتية (CDE).")}
        </p>
      </header>

      <ProjectCard project={memo.project} onSave={saveProject}>
        <div className="space-y-4">
          <div>
            <div
              role="progressbar"
              aria-label={tr("تقدّم المذكرة")}
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={done}
              className="flex gap-1"
            >
              {MEMO_CHAPTERS.map((c) => (
                <span key={c} className="h-2 flex-1 overflow-hidden rounded-full bg-white/20">
                  <span
                    className="block h-full rounded-full bg-emerald-400"
                    style={{ width: `${(progress[c].done / progress[c].total) * 100}%` }}
                  />
                </span>
              ))}
            </div>
            <p className="mt-2 text-sm opacity-90">
              {tr("{{v0}} من {{v1}} خانة مكتوبة", { v0: done, v1: total })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {next && (
              <Button
                asChild
                className="bg-white text-slate-900 hover:bg-white/90 focus-visible:ring-white"
              >
                <Link to="/dashboard/cde/$module" params={{ module: next }}>
                  {done === 0
                    ? tr("ابدأ بفصل {{v0}}", { v0: tr(SHORT_NAMES[next]) })
                    : tr("تابع: {{v0}}", { v0: tr(SHORT_NAMES[next]) })}
                </Link>
              </Button>
            )}
            <Button
              variant="outline"
              className={light}
              disabled={done === 0}
              onClick={() =>
                void import("@/components/memo/print-memo").then((m) => m.printMemo(memo))
              }
            >
              <Printer className="me-1 h-4 w-4" /> {tr("اطبع المذكرة")}
            </Button>
          </div>
        </div>
      </ProjectCard>

      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MEMO_CHAPTERS.map((c, i) => {
          const p = progress[c];
          const complete = p.done === p.total;
          const figure = chapterFigure(c, memo);
          return (
            <li key={c}>
              <Link
                to="/dashboard/cde/$module"
                params={{ module: c }}
                className="flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChapterPreview chapter={c} memo={memo} />
                <div className="flex-1">
                  <h2 className="flex items-baseline gap-2 font-bold">
                    <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                    {t(`cde.modules.${c}.title`)}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {figure ?? t(`cde.modules.${c}.desc`)}
                  </p>
                </div>
                <p
                  className={cn(
                    "flex items-center gap-1.5 text-sm",
                    complete ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {complete && <Check className="h-4 w-4 text-success" aria-hidden />}
                  {complete
                    ? tr("مكتمل")
                    : p.done === 0
                      ? tr("لم يبدأ بعد")
                      : tr("{{v0}} من {{v1}} خانات", { v0: p.done, v1: p.total })}
                </p>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="max-w-md">
        <SupervisorCard />
      </div>
    </div>
  );
}
