import { Link } from "@tanstack/react-router";
import { ArrowRight, Printer } from "lucide-react";
import type { ReactNode } from "react";
import { ChapterComments } from "@/components/memo/ChapterComments";
import { SaveNote } from "@/components/memo/SaveNote";
import { SuggestButton } from "@/components/memo/SuggestButton";
import { useStudentFile } from "@/components/student/student-context";
import { Button } from "@/components/ui/button";
import type { StudentTool } from "@/lib/student/works";
import { tr } from "@/lib/tr";

export const TOOL_NAMES: Record<StudentTool, { title: string; about: string }> = {
  research: {
    title: "خطة البحث",
    about: "الإشكالية أولاً، ثم الأسئلة والمنهج، ثم الفصول بتواريخها.",
  },
  references: {
    title: "المراجع",
    about: "سجّل كل مرجع مرة واحدة. تُرتَّب القائمة وحدها وتُطبع مع المذكرة.",
  },
  innovation: {
    title: "الجوانب الابتكارية",
    about: "ما المشكلة، ما الحل، وما الذي لا يفعله غيرك.",
  },
  prototype: {
    title: "النموذج الأولي",
    about: "ما الذي يعمل اليوم، من جرّبه، وماذا بقي.",
  },
  patent: {
    title: "ملف البراءة",
    about: "البحث عن الأسبقية أولاً، ثم أجزاء الملف كما يطلبها INAPI.",
  },
  defense: {
    title: "عرض المناقشة",
    about: "شرائح مبنية على ما كتبته، وأسئلة تتوقعها من اللجنة.",
  },
};

const CAN_SUGGEST: StudentTool[] = ["research", "innovation"];

/** The frame of every tool of the path: where you are, what is saved, what the supervisor says. */
export function ToolShell({ tool, children }: { tool: StudentTool; children: ReactNode }) {
  const store = useStudentFile();
  const { memo } = store.file;
  const { done, total } = store.progress.tools[tool];
  const name = TOOL_NAMES[tool];
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Button asChild variant="ghost" size="sm" className="-ms-2 min-w-0 max-w-full">
          <Link to="/dashboard/graduation">
            <ArrowRight className="me-1 h-4 w-4 shrink-0 ltr:rotate-180" />
            <bdi className="truncate">{memo.project.title || tr("مسار التخرج")}</bdi>
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          <SaveNote state={store.saveState} onRetry={store.saveNow} />
          <Button
            variant="ghost"
            size="sm"
            disabled={done === 0}
            onClick={() =>
              void import("@/components/student/print-file").then((m) =>
                m.printStudentFile(store.file, tool),
              )
            }
          >
            <Printer aria-hidden /> {tr("اطبع")}
          </Button>
        </div>
      </div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="text-2xl font-bold">{tr(name.title)}</h1>
          <p className="mt-1 text-muted-foreground">{tr(name.about)}</p>
        </div>
        {CAN_SUGGEST.includes(tool) && (
          <SuggestButton
            full={done === total}
            ready={memo.project.title.trim().length >= 2}
            pending={store.suggesting === tool}
            onSuggest={() => void store.suggest(tool as "research" | "innovation")}
          />
        )}
      </header>
      {children}
      <ChapterComments chapter={tool} />
    </div>
  );
}
