import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Slide } from "@/lib/student/defense";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** The talk said aloud against the clock, one slide at a time. */
export function Rehearsal({
  slides,
  minutes,
  onClose,
}: {
  slides: Slide[];
  minutes: number;
  onClose: () => void;
}) {
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(() => performance.now());
  const [ended, setEnded] = useState<number | null>(null);
  const started = useRef(performance.now());
  const entered = useRef(performance.now());
  const spent = useRef<number[]>(slides.map(() => 0));
  const box = useRef<HTMLDivElement>(null);

  const leave = useCallback(() => {
    const t = performance.now();
    spent.current[at] += (t - entered.current) / 1000;
    entered.current = t;
  }, [at]);
  const go = useCallback(
    (by: 1 | -1) => {
      leave();
      if (at + by >= slides.length) setEnded((performance.now() - started.current) / 1000);
      else setAt(Math.max(0, at + by));
    },
    [at, leave, slides.length],
  );

  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus();
  }, []);

  const elapsed = ended ?? (now - started.current) / 1000;
  const limit = minutes * 60;
  const late = elapsed > limit;
  const slide = slides[at];

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal="true"
      aria-label={tr("تدرّب بالوقت")}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-background outline-none"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        if (ended !== null) return;
        const rtl = document.documentElement.dir === "rtl";
        if (e.key === " " || e.key === "PageDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight")) {
          e.preventDefault();
          go(1);
        }
        if (e.key === "PageUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft")) {
          e.preventDefault();
          go(-1);
        }
      }}
    >
      <div className="flex items-center justify-between gap-3 border-b p-3">
        <p className={cn("text-xl font-bold tabular-nums", late && "text-destructive")} dir="ltr">
          {clock(elapsed)} / {clock(limit)}
        </p>
        <Button variant="ghost" onClick={onClose}>
          <X aria-hidden /> {tr("إنهاء")}
        </Button>
      </div>
      {ended === null ? (
        <>
          <div className="flex-1 overflow-y-auto p-6 md:p-12">
            <div className="mx-auto max-w-4xl">
              <p className="text-muted-foreground tabular-nums">
                {tr("{{v0}} من {{v1}}", { v0: at + 1, v1: slides.length })}
              </p>
              <h2 className="mt-2 text-3xl font-bold md:text-5xl" dir="auto">
                {slide.title}
              </h2>
              <ul className="mt-8 list-disc space-y-4 ps-6 text-xl md:text-2xl">
                {slide.points.map((p, i) => (
                  <li key={i} dir="auto">
                    {p}
                  </li>
                ))}
              </ul>
              {slide.note && (
                <p dir="auto" className="mt-10 whitespace-pre-wrap rounded-xl bg-muted p-4">
                  {slide.note}
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-between gap-3 border-t p-3">
            <Button variant="outline" disabled={at === 0} onClick={() => go(-1)}>
              <ArrowRight className="ltr:rotate-180" aria-hidden /> {tr("السابقة")}
            </Button>
            <Button onClick={() => go(1)}>
              {at === slides.length - 1 ? tr("انتهيت") : tr("التالية")}
              <ArrowLeft className="ltr:rotate-180" aria-hidden />
            </Button>
          </div>
        </>
      ) : (
        <div className="flex-1 overflow-y-auto p-6 md:p-12">
          <div className="mx-auto max-w-xl space-y-5">
            <h2 className="text-2xl font-bold">
              {late
                ? tr("تجاوزت الوقت بـ {{v0}}", { v0: clock(elapsed - limit) })
                : tr("انتهيت في {{v0}}، وبقي لك {{v1}}", {
                    v0: clock(elapsed),
                    v1: clock(limit - elapsed),
                  })}
            </h2>
            <ul className="space-y-1.5">
              {slides.map((s, i) => (
                <li key={s.key} className="flex justify-between gap-3 border-b pb-1.5 text-sm">
                  <span className="truncate">{s.title}</span>
                  <span className="tabular-nums" dir="ltr">
                    {clock(spent.current[i])}
                  </span>
                </li>
              ))}
            </ul>
            <Button onClick={onClose}>{tr("عد إلى الشرائح")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
