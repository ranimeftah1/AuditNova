import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { GrowText } from "@/components/memo/GrowText";
import { IdeaList } from "@/components/memo/IdeaList";
import { NumberInput } from "@/components/memo/NumberInput";
import { defenseSource } from "@/components/student/defense-source";
import { Rehearsal } from "@/components/student/Rehearsal";
import { useStudentFile } from "@/components/student/student-context";
import { Button } from "@/components/ui/button";
import {
  buildSlides,
  juryQuestions,
  minutesNeeded,
  refreshSlides,
  SLIDE_HINTS,
  type Slide,
} from "@/lib/student/defense";
import type { StudentWorks } from "@/lib/student/works";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Defense = StudentWorks["defense"];

/** The slides, the timing, and the questions of the jury. */
export function DefenseEditor({
  content,
  onChange,
}: {
  content: Defense;
  onChange: (content: Defense) => void;
}) {
  const { file } = useStudentFile();
  const [rehearsing, setRehearsing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const source = defenseSource(file);
  const { slides } = content;
  const needed = minutesNeeded(slides);
  const questions = juryQuestions(source);
  const set = (patch: Partial<Defense>) => onChange({ ...content, ...patch });
  const setSlide = (i: number, patch: Partial<Slide>) =>
    set({ slides: slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const move = (i: number, by: 1 | -1) => {
    const next = [...slides];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set({ slides: next });
  };

  const refresh = () => {
    set({ slides: refreshSlides(slides, buildSlides(source, tr)) });
    if (slides.length) toast.success(tr("تحدّثت الشرائح من ملفك. ما عدّلته بيدك بقي كما هو."));
  };
  const download = async () => {
    setExporting(true);
    try {
      const { exportDefense } = await import("@/components/student/export-pptx");
      const empty = await exportDefense(file);
      if (empty.length) {
        toast.info(tr("نُزّل العرض دون الشرائح الفارغة: {{v0}}", { v0: empty.join("، ") }));
      }
    } catch (e) {
      console.error("[defense] export failed:", e);
      toast.error(tr("لم يُنشأ ملف العرض. حاول مرة أخرى."));
    } finally {
      setExporting(false);
    }
  };

  if (!slides.length) {
    return (
      <section className="rounded-2xl border border-dashed p-8 text-center">
        <p className="mx-auto max-w-lg">
          {tr(
            "كل ما كتبته في ملفك يصبح شرائح: العنوان، المشكلة، السوق، الأرقام. ثم تعدّلها كما تريد وتنزّلها بصيغة PowerPoint.",
          )}
        </p>
        <Button className="mt-4" onClick={refresh}>
          {tr("ابنِ الشرائح من ملفي")}
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border bg-card p-4">
        <div className="flex items-end gap-4">
          <label className="block w-28 space-y-1">
            <span className="text-sm font-semibold">{tr("الوقت المسموح (دقيقة)")}</span>
            <NumberInput
              value={content.minutes}
              max={60}
              onChange={(n) => set({ minutes: Math.min(60, Math.max(5, Math.round(n))) })}
            />
          </label>
          <p
            role="status"
            className={cn(
              "pb-2 text-sm",
              needed > content.minutes ? "font-semibold text-destructive" : "text-muted-foreground",
            )}
          >
            {needed > content.minutes
              ? tr("{{v0}} شريحة تحتاج حوالي {{v1}} دقيقة: اختصر أو احذف بعضها.", {
                  v0: slides.length,
                  v1: needed,
                })
              : tr("{{v0}} شريحة، حوالي {{v1}} دقيقة", { v0: slides.length, v1: needed })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={refresh}>
            <RefreshCw aria-hidden /> {tr("حدّث من ملفي")}
          </Button>
          <Button variant="outline" onClick={() => setRehearsing(true)}>
            <Play aria-hidden /> {tr("تدرّب بالوقت")}
          </Button>
          <Button disabled={exporting} onClick={() => void download()}>
            {exporting ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : (
              <Download aria-hidden />
            )}
            {tr("نزّل PowerPoint")}
          </Button>
        </div>
      </section>

      <ol className="grid gap-4 lg:grid-cols-2">
        {slides.map((s, i) => {
          const hint = SLIDE_HINTS[s.key];
          const edges = s.key === "cover" || s.key === "thanks";
          return (
            <li key={s.key} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                <GrowText
                  aria-label={tr("عنوان الشريحة {{v0}}", { v0: i + 1 })}
                  boxClassName="min-w-0 flex-1 rounded text-lg font-bold focus-within:ring-2 focus-within:ring-ring"
                  maxLength={200}
                  value={s.title}
                  placeholder={tr("عنوان الشريحة")}
                  onChange={(e) => setSlide(i, { title: e.target.value, edited: true })}
                />
                {!edges && (
                  <span className="flex shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      disabled={i <= 1}
                      aria-label={tr("قدّم الشريحة {{v0}}", { v0: i + 1 })}
                      onClick={() => move(i, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      disabled={i >= slides.length - 2}
                      aria-label={tr("أخّر الشريحة {{v0}}", { v0: i + 1 })}
                      onClick={() => move(i, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      aria-label={tr("احذف الشريحة {{v0}}", { v0: i + 1 })}
                      onClick={() => set({ slides: slides.filter((_, j) => j !== i) })}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </div>
              {hint && s.points.length === 0 && (
                <p className="flex items-start gap-2 rounded-lg bg-warning/10 p-2.5 text-sm">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {tr(hint)}
                </p>
              )}
              <IdeaList
                label={s.title || tr("عنوان الشريحة")}
                ideas={s.points}
                onChange={(points) => setSlide(i, { points: points.slice(0, 12), edited: true })}
                tint="bg-muted"
              />
              <label className="block border-t pt-2">
                <span className="text-xs text-muted-foreground">
                  {tr("ما ستقوله (لا يظهر على الشاشة)")}
                </span>
                <GrowText
                  aria-label={tr("ملاحظات الشريحة {{v0}}", { v0: i + 1 })}
                  boxClassName="mt-1 min-h-10 rounded text-sm focus-within:ring-2 focus-within:ring-ring"
                  maxLength={3000}
                  value={s.note}
                  onChange={(e) => setSlide(i, { note: e.target.value })}
                />
              </label>
            </li>
          );
        })}
      </ol>
      {slides.length < 40 && (
        <Button
          variant="outline"
          onClick={() => {
            const mine: Slide = {
              key: `x${Date.now().toString(36)}`,
              title: "",
              points: [],
              note: "",
              edited: true,
            };
            set({ slides: [...slides.slice(0, -1), mine, ...slides.slice(-1)] });
          }}
        >
          <Plus aria-hidden /> {tr("أضف شريحة")}
        </Button>
      )}

      <section className="space-y-4 rounded-2xl border bg-card p-5">
        <div>
          <h2 className="text-lg font-bold">{tr("أسئلة تتوقعها من اللجنة")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("الأولى سببها نقص في ملفك: أكمله أو حضّر الجواب. اكتب جواباً من سطرين لكل سؤال.")}
          </p>
        </div>
        <ul className="space-y-3">
          {questions.map((q) => (
            <li key={q.id} className="rounded-xl bg-muted/50 p-3">
              <p className="font-semibold">{tr(q.question)}</p>
              {q.because && (
                <p className="mt-0.5 flex items-center gap-1.5 text-sm">
                  <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
                  {tr(q.because)}
                </p>
              )}
              <GrowText
                aria-label={tr("جوابك: {{v0}}", { v0: tr(q.question) })}
                boxClassName="mt-2 min-h-12 rounded-lg border bg-background p-2 text-sm focus-within:ring-2 focus-within:ring-ring"
                placeholder={tr("جوابك")}
                maxLength={3000}
                value={content.answers[q.id] ?? ""}
                onChange={(e) => set({ answers: { ...content.answers, [q.id]: e.target.value } })}
              />
            </li>
          ))}
        </ul>
      </section>
      {rehearsing && (
        <Rehearsal slides={slides} minutes={content.minutes} onClose={() => setRehearsing(false)} />
      )}
    </div>
  );
}
