import { chapterHtml } from "@/components/memo/print-memo";
import { toolHtml } from "@/components/student/print-file";
import { TOOL_NAMES } from "@/components/student/ToolShell";
import i18n from "@/lib/i18n";
import { MEMO_CHAPTERS } from "@/lib/memo/content";
import type { StudentFile } from "@/lib/student.functions";
import { stepsOf } from "@/lib/student/paths";
import { STUDENT_TOOLS } from "@/lib/student/works";
import { tr } from "@/lib/tr";

export type ReadingPart = { id: string; title: string; html: string };

/**
 * The file as its supervisor reads it: every part of the path in order, written or
 * not, then whatever else holds something. The HTML is built from escaped texts.
 */
export function readingParts(file: StudentFile): ReadingPart[] {
  const steps = stepsOf(file.journey.path ?? "micro");
  const wanted = steps.flatMap((s) => ((s.chapter ?? s.tool) ? [(s.chapter ?? s.tool)!] : []));
  const all = [...new Set([...wanted, ...MEMO_CHAPTERS, ...STUDENT_TOOLS])];
  return all
    .map((id) => {
      const chapter = MEMO_CHAPTERS.find((c) => c === id);
      const tool = STUDENT_TOOLS.find((t) => t === id);
      return {
        id,
        title: chapter ? i18n.t(`cde.modules.${chapter}.title`) : tr(TOOL_NAMES[tool!].title),
        html: chapter ? chapterHtml(file.memo, chapter) : toolHtml(file.works, tool!),
      };
    })
    .filter((p) => p.html || wanted.includes(p.id as never));
}
