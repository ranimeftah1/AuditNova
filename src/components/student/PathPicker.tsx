import { useState } from "react";
import { ArrowRight, BookOpen, Check, Lightbulb, Rocket, Store } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CHOICE_QUESTIONS,
  GRAD_PATHS,
  guidePath,
  PATHS,
  type Answer,
  type ChoiceQuestion,
  type GradPath,
} from "@/lib/student/paths";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export const PATH_ICONS: Record<GradPath, LucideIcon> = {
  academic: BookOpen,
  micro: Store,
  startup: Rocket,
  patent: Lightbulb,
};

/** Four ways to graduate, and up to four questions for the student who hesitates. */
export function PathPicker({
  current,
  onPick,
  onBack,
}: {
  current: GradPath | null;
  onPick: (path: GradPath) => void;
  onBack?: () => void;
}) {
  const [answers, setAnswers] = useState<Partial<Record<ChoiceQuestion, Answer>> | null>(null);
  const guide = answers ? guidePath(answers) : null;
  const advised = guide && "path" in guide ? guide.path : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header>
        {onBack && (
          <Button variant="ghost" size="sm" className="-ms-2 mb-2" onClick={onBack}>
            <ArrowRight className="me-1 h-4 w-4 ltr:rotate-180" /> {tr("عد إلى مساري")}
          </Button>
        )}
        <h1 className="text-2xl font-bold">{tr("كيف تريد أن تتخرج؟")}</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          {current
            ? tr("يمكنك تغيير المسار في أي وقت. ما كتبته يبقى محفوظاً، وتجده إذا عدت.")
            : tr("اختر مسارك، وتظهر لك خطواته وأدواته. يمكنك تغييره لاحقاً دون أن تضيع عملك.")}
        </p>
      </header>

      <section
        aria-live="polite"
        className="rounded-2xl border bg-card p-5"
        aria-label={tr("مساعدة على الاختيار")}
      >
        {!guide ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>{tr("متردد؟ أجب عن أربعة أسئلة على الأكثر، ونقترح عليك مساراً.")}</p>
            <Button variant="outline" onClick={() => setAnswers({})}>
              {tr("ساعدني على الاختيار")}
            </Button>
          </div>
        ) : "ask" in guide ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold">{tr(CHOICE_QUESTIONS[guide.ask])}</p>
            <div className="flex gap-2">
              <Button onClick={() => setAnswers({ ...answers, [guide.ask]: "yes" })}>
                {tr("نعم")}
              </Button>
              <Button
                variant="outline"
                onClick={() => setAnswers({ ...answers, [guide.ask]: "no" })}
              >
                {tr("لا")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold">
                {tr("نقترح عليك: {{v0}}", { v0: tr(PATHS[guide.path].name) })}
              </p>
              <p className="text-sm text-muted-foreground">{tr(guide.why)}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setAnswers({})}>
              {tr("أجب من جديد")}
            </Button>
          </div>
        )}
      </section>

      <ul className="grid gap-4 md:grid-cols-2">
        {GRAD_PATHS.map((path) => {
          const info = PATHS[path];
          const Icon = PATH_ICONS[path];
          const mine = path === current;
          return (
            <li
              key={path}
              className={cn(
                "flex flex-col rounded-2xl border bg-card p-5",
                advised === path && "border-primary ring-2 ring-primary/30",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h2 className="text-lg font-bold">{tr(info.name)}</h2>
              </div>
              <p className="mt-3">{tr(info.fits)}</p>
              <dl className="mt-3 flex-1 space-y-1.5 text-sm">
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="text-muted-foreground">{tr("يرافقك:")}</dt>
                  <dd>{tr(info.guide)}</dd>
                </div>
                <div className="flex flex-wrap gap-x-1.5">
                  <dt className="text-muted-foreground">{tr("تخرج بـ:")}</dt>
                  <dd>{tr(info.result)}</dd>
                </div>
              </dl>
              <Button
                className="mt-4 self-start"
                variant={advised === path || (!advised && !current) ? "default" : "outline"}
                disabled={mine}
                onClick={() => onPick(path)}
              >
                {mine ? (
                  <>
                    <Check aria-hidden /> {tr("مسارك الحالي")}
                  </>
                ) : (
                  tr("اختر هذا المسار")
                )}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
