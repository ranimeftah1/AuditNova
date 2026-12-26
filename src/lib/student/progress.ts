import { memoProgress } from "@/lib/cde.functions";
import type { MemoChapter } from "@/lib/memo/content";
import type { StudentFile } from "@/lib/student.functions";
import { stepsOf, type Step } from "@/lib/student/paths";
import { STUDENT_TOOLS, workProgress, type StudentTool } from "@/lib/student/works";

/** How far a student has come along the path they chose. */

export type Progress = { done: number; total: number };
export type FileProgress = {
  journey: StudentFile["journey"];
  tools: Record<StudentTool, Progress>;
  chapters: Record<MemoChapter, Progress>;
};

export const progressOfFile = (file: StudentFile): FileProgress => ({
  journey: file.journey,
  tools: Object.fromEntries(
    STUDENT_TOOLS.map((t) => [t, workProgress(t, file.works[t])]),
  ) as Record<StudentTool, Progress>,
  chapters: memoProgress(file.memo),
});

/** Whether a step is done: by its own work, by the supervisor's answer, or ticked by hand. */
export function stepDone(
  step: Step,
  at: FileProgress,
  supervised: boolean,
): { done: boolean; part: Progress | null } {
  if (step.chapter) {
    const part = at.chapters[step.chapter];
    return { done: part.done === part.total, part };
  }
  if (step.tool) {
    const part = at.tools[step.tool];
    return { done: part.done === part.total, part };
  }
  if (step.supervisor && supervised) return { done: true, part: null };
  return { done: at.journey.stepsDone.includes(step.id), part: null };
}

export function pathProgress(at: FileProgress, supervised: boolean) {
  const { path } = at.journey;
  const none: Step | undefined = undefined;
  if (!path) return { done: 0, total: 0, next: none, nextWork: none };
  // Becoming a company is an open door, not a duty: it does not hold the path back.
  const steps = stepsOf(path).filter((s) => !s.start);
  const left = steps.filter((s) => !stepDone(s, at, supervised).done);
  return {
    done: steps.length - left.length,
    total: steps.length,
    next: left[0] as Step | undefined,
    /** The next one done on the platform itself. */
    nextWork: left.find((s) => s.chapter || s.tool),
  };
}

/** Whole days from today to a date, in the reader's own calendar. */
export function daysLeft(date: string, now = new Date()): number {
  const [y, m, d] = date.split("-").map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}
