import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ensureStudentAccount } from "@/lib/academic-access";
import { practiceScores, recordPractice } from "@/lib/practice.functions";
import {
  isRight,
  readNumber,
  seeded,
  TOPICS,
  type Exercise,
  type Field,
  type Topic,
} from "@/lib/student/practice";
import { dz } from "@/lib/dz";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/practice")({
  beforeLoad: ensureStudentAccount,
  head: () => ({
    meta: [{ title: tr("التمارين — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: PracticePage,
});

const LEVELS = { 1: "الأساسيات", 2: "المستوى الثاني", 3: "المستوى الثالث" } as const;
const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function PracticePage() {
  const [open, setOpen] = useState<{ topic: Topic; seed: number } | null>(null);
  const scoresFn = useTypedServerFn(practiceScores);
  const { data: scores } = useQuery({ queryKey: ["practice-scores"], queryFn: () => scoresFn() });

  if (open) {
    return (
      <TopicExercise
        key={`${open.topic.id}-${open.seed}`}
        topic={open.topic}
        seed={open.seed}
        onAnother={() => setOpen({ topic: open.topic, seed: newSeed() })}
        onBack={() => setOpen(null)}
      />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">{tr("التمارين")}</h1>
        <p className="mt-1 max-w-2xl text-muted-foreground">
          {tr("أرقام جديدة في كل مرة، وتصحيح مع الحل المفصّل. القواعد جزائرية، سنة 2026.")}
        </p>
      </header>
      {([1, 2, 3] as const).map((level) => (
        <section key={level} className="space-y-3">
          <h2 className="text-lg font-bold">{tr(LEVELS[level])}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TOPICS.filter((t) => t.level === level).map((t) => {
              const s = scores?.find((x) => x.topic === t.id);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setOpen({ topic: t, seed: newSeed() })}
                    className="flex h-full w-full flex-col rounded-2xl border bg-card p-4 text-start transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="font-bold">{tr(t.title)}</span>
                    <span className="mt-1 flex-1 text-sm text-muted-foreground">{tr(t.about)}</span>
                    <span className="mt-3 text-sm">
                      {s
                        ? tr("{{v0}} صحيحة من {{v1}}", { v0: s.correct, v1: s.attempts })
                        : tr("لم تجرّبه بعد")}
                      {s && s.streak >= 3 && (
                        <span className="ms-2 font-semibold text-success">
                          {tr("{{v0}} متتالية", { v0: s.streak })}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const shown = (f: Field) =>
  typeof f.answer === "string" ? f.answer : f.exact ? String(f.answer) : `${dz(f.answer)}`;

function TopicExercise({
  topic,
  seed,
  onAnother,
  onBack,
}: {
  topic: Topic;
  seed: number;
  onAnother: () => void;
  onBack: () => void;
}) {
  const qc = useQueryClient();
  const recordFn = useTypedServerFn(recordPractice);
  const [exercise] = useState<Exercise>(() => topic.make(seeded(seed), tr));
  const [given, setGiven] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);

  const right = (f: Field) => isRight(f, given[f.id] ?? "");
  const good = exercise.fields.filter(right).length;
  const all = good === exercise.fields.length;

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (checked) return;
    // A box left empty or unreadable is not a wrong answer: ask for it first.
    const bad = exercise.fields
      .filter((f) =>
        typeof f.answer === "string" ? !given[f.id] : readNumber(given[f.id] ?? "") === null,
      )
      .map((f) => f.id);
    setMissing(bad);
    if (bad.length) {
      document.getElementById(`answer-${bad[0]}`)?.focus();
      return;
    }
    reveal(exercise.fields.every(right));
  };
  const reveal = (correct: boolean) => {
    setChecked(true);
    void recordFn({ topic: topic.id, correct })
      .then(() => qc.invalidateQueries({ queryKey: ["practice-scores"] }))
      // The exercise stays useful even when the score is not saved.
      .catch((err) => console.error("[practice] score not saved:", err));
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5 p-4 md:p-6">
      <Button variant="ghost" size="sm" className="-ms-2" onClick={onBack}>
        <ArrowRight className="me-1 h-4 w-4 ltr:rotate-180" /> {tr("كل التمارين")}
      </Button>
      <h1 className="text-2xl font-bold">{tr(topic.title)}</h1>
      <div className="space-y-1 rounded-2xl border bg-card p-5 text-lg">
        {exercise.story.map((s) => (
          <p key={s}>{s}</p>
        ))}
      </div>
      <form onSubmit={check} noValidate className="space-y-4">
        {exercise.fields.map((f) => {
          const id = `answer-${f.id}`;
          const empty = missing.includes(f.id);
          const ok = checked && right(f);
          return (
            <div key={f.id} className="space-y-1.5">
              <label htmlFor={id} className="font-medium">
                {tr(f.label)}
              </label>
              <div className="flex items-center gap-2">
                {f.options ? (
                  <select
                    id={id}
                    disabled={checked}
                    aria-invalid={empty || (checked && !ok)}
                    aria-describedby={empty || checked ? `${id}-note` : undefined}
                    value={given[f.id] ?? ""}
                    onChange={(e) => {
                      setGiven({ ...given, [f.id]: e.target.value });
                      setMissing(missing.filter((m) => m !== f.id));
                    }}
                    className="h-11 w-40 rounded-md border border-input bg-background px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">{tr("اختر")}</option>
                    {f.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={id}
                    dir="ltr"
                    inputMode="decimal"
                    autoComplete="off"
                    disabled={checked}
                    aria-invalid={empty || (checked && !ok)}
                    aria-describedby={empty || checked ? `${id}-note` : undefined}
                    className="h-11 max-w-56 text-base tabular-nums"
                    value={given[f.id] ?? ""}
                    onChange={(e) => {
                      setGiven({ ...given, [f.id]: e.target.value });
                      setMissing(missing.filter((m) => m !== f.id));
                    }}
                  />
                )}
                {checked &&
                  (ok ? (
                    <Check className="h-5 w-5 text-success" aria-label={tr("صحيح")} />
                  ) : (
                    <X className="h-5 w-5 text-destructive" aria-label={tr("خطأ")} />
                  ))}
              </div>
              {empty && (
                <p id={`${id}-note`} className="text-sm text-destructive">
                  {f.options ? tr("اختر جواباً.") : tr("اكتب رقماً، مثل 12500 أو 12500,50.")}
                </p>
              )}
              {checked && !ok && (
                <p id={`${id}-note`} className="text-sm">
                  {tr("الجواب: {{v0}}", { v0: shown(f) })}
                </p>
              )}
            </div>
          );
        })}
        {!checked && (
          <div className="flex gap-2">
            <Button type="submit">{tr("تحقق من أجوبتي")}</Button>
            <Button type="button" variant="ghost" onClick={() => reveal(false)}>
              {tr("أرني الحل")}
            </Button>
          </div>
        )}
      </form>
      {checked && (
        <section role="status" className="space-y-3 rounded-2xl border bg-card p-5">
          <h2 className={cn("text-lg font-bold", all && "text-success")}>
            {all
              ? tr("كل الأجوبة صحيحة")
              : tr("{{v0}} من {{v1}} صحيحة", { v0: good, v1: exercise.fields.length })}
          </h2>
          <ol className="list-decimal space-y-1 ps-5">
            {exercise.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <Button autoFocus onClick={onAnother}>
            {tr("تمرين آخر")}
          </Button>
        </section>
      )}
    </div>
  );
}
