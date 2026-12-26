import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Printer } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ChapterComments } from "@/components/memo/ChapterComments";
import { SHORT_NAMES } from "@/components/memo/chapters";
import { useProjectMemo } from "@/components/memo/memo-context";
import { SaveNote } from "@/components/memo/SaveNote";
import { SuggestButton } from "@/components/memo/SuggestButton";
import { useAccount } from "@/hooks/use-account";
import { MEMO_CHAPTERS, type MemoChapter } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** The path across the six chapters: where you are, what is done, what is left. */
function Path({ current }: { current: MemoChapter }) {
  const { progress } = useProjectMemo();
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const list = here.current?.parentElement;
    if (!here.current || !list) return;
    const a = here.current.getBoundingClientRect();
    const b = list.getBoundingClientRect();
    list.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2);
  }, [current]);
  return (
    <nav aria-label={tr("فصول المذكرة")}>
      <ol className="relative -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-6 md:px-0">
        {MEMO_CHAPTERS.map((c, i) => {
          const { done, total } = progress[c];
          const active = c === current;
          return (
            <li key={c} ref={active ? here : undefined} className="shrink-0 md:shrink">
              <Link
                to="/dashboard/cde/$module"
                params={{ module: c }}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block min-w-28 rounded-xl px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-w-0",
                  active ? "bg-card font-bold shadow-sm ring-1 ring-border" : "hover:bg-muted",
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="truncate">{tr(SHORT_NAMES[c])}</span>
                  {done === total && (
                    <Check aria-label={tr("مكتمل")} className="h-3.5 w-3.5 shrink-0 text-success" />
                  )}
                </span>
                <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted-foreground/20">
                  <span
                    className={cn("block h-full", done === total ? "bg-success" : "bg-primary")}
                    style={{ width: `${(done / total) * 100}%` }}
                  />
                </span>
                <span className="sr-only">
                  {tr("{{v0}} من {{v1}} خانات", { v0: done, v1: total })}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function ChapterShell({ chapter, children }: { chapter: MemoChapter; children: ReactNode }) {
  const { t } = useTranslation();
  const { memo, progress, suggest, suggesting, saveState, saveNow } = useProjectMemo();
  const at = MEMO_CHAPTERS.indexOf(chapter);
  const before = MEMO_CHAPTERS[at - 1];
  const after = MEMO_CHAPTERS[at + 1];
  const { done, total } = progress[chapter];
  // The student's chapters belong to a path; the micro-enterprise's to the memo itself.
  const student = useAccount()?.profile?.account_type === "academic";
  const home = student ? "/dashboard/graduation" : "/dashboard/cde";

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Button asChild variant="ghost" size="sm" className="-ms-2 min-w-0 max-w-full">
          <Link to={home}>
            <ArrowRight className="me-1 h-4 w-4 shrink-0 ltr:rotate-180" />
            <bdi className="truncate">{memo.project.title || tr("المذكرة")}</bdi>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <SaveNote state={saveState} onRetry={saveNow} />
          <Button
            variant="ghost"
            size="sm"
            disabled={done === 0}
            onClick={() =>
              void import("@/components/memo/print-memo").then((m) => m.printMemo(memo, [chapter]))
            }
          >
            <Printer className="me-1 h-4 w-4" /> {tr("اطبع")}
          </Button>
        </div>
      </div>
      <Path current={chapter} />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-2xl font-bold">{t(`cde.modules.${chapter}.title`)}</h1>
          <p className="mt-1 text-muted-foreground">{t(`cde.modules.${chapter}.longDesc`)}</p>
        </div>
        <SuggestButton
          full={done === total}
          ready={memo.project.title.length >= 2 && memo.project.summary.length >= 20}
          pending={suggesting === chapter}
          onSuggest={() => void suggest(chapter)}
        />
      </header>
      {children}
      <ChapterComments chapter={chapter} />
      <footer className="flex flex-wrap justify-between gap-2 border-t pt-4">
        {before ? (
          <Button asChild variant="ghost">
            <Link to="/dashboard/cde/$module" params={{ module: before }}>
              <ArrowRight className="me-1 h-4 w-4 ltr:rotate-180" /> {tr(SHORT_NAMES[before])}
            </Link>
          </Button>
        ) : (
          <span />
        )}
        <Button asChild variant={after ? "default" : "outline"}>
          {after ? (
            <Link to="/dashboard/cde/$module" params={{ module: after }}>
              {tr("التالي: {{v0}}", { v0: tr(SHORT_NAMES[after]) })}
              <ArrowRight className="ms-1 h-4 w-4 rtl:rotate-180" />
            </Link>
          ) : (
            <Link to={home}>{student ? tr("عد إلى مساري") : tr("عد إلى المذكرة")}</Link>
          )}
        </Button>
      </footer>
    </div>
  );
}
