import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { draftsSettled, useDrafts, type SaveState } from "@/hooks/use-drafts";
import { memoProgress, saveMemoProject, type MemoProject } from "@/lib/cde.functions";
import type { MemoChapter } from "@/lib/memo/content";
import {
  getStudentFile,
  saveJourney,
  saveStudentWork,
  suggestStudentWork,
  type Journey,
  type StudentFile,
} from "@/lib/student.functions";
import { stepsOf, type Step } from "@/lib/student/paths";
import {
  fillWork,
  STUDENT_TOOLS,
  workProgress,
  type StudentTool,
  type StudentWorks,
} from "@/lib/student/works";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

const KEY = ["student-file"];

type Progress = { done: number; total: number };
type StudentStore = {
  file: StudentFile;
  setJourney: (patch: Partial<Journey>) => void;
  setWork: <K extends StudentTool>(tool: K, content: StudentWorks[K]) => void;
  saveProject: (project: MemoProject) => Promise<void>;
  suggest: (tool: "research" | "innovation") => Promise<void>;
  suggesting: StudentTool | null;
  tools: Record<StudentTool, Progress>;
  chapters: Record<MemoChapter, Progress>;
  saveState: SaveState;
  saveNow: () => void;
};

const Context = createContext<StudentStore | null>(null);

export function useStudentFile(): StudentStore {
  const store = useContext(Context);
  if (!store) throw new Error("useStudentFile outside the student's file");
  return store;
}

/** Same idea as the memo: what is typed shows at once and is saved a moment later. */
export function StudentProvider({
  loading,
  failed,
  children,
}: {
  loading: ReactNode;
  failed: (retry: () => void) => ReactNode;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const getFn = useTypedServerFn(getStudentFile);
  const journeyFn = useTypedServerFn(saveJourney);
  const workFn = useTypedServerFn(saveStudentWork);
  const projectFn = useTypedServerFn(saveMemoProject);
  const suggestFn = useTypedServerFn(suggestStudentWork);
  const [suggesting, setSuggesting] = useState<StudentTool | null>(null);

  const {
    data: file,
    isError,
    refetch,
  } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      await draftsSettled();
      return getFn();
    },
    // The page is the only writer: reading again could put older text over newer.
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const drafts = useDrafts<StudentTool | "journey">((key, value) => {
    if (key !== "journey") return workFn({ tool: key, content: value });
    const { graduatedAt: _set, ...journey } = value as Journey;
    return journeyFn(journey);
  });

  if (isError) return failed(() => void refetch());
  if (!file) return loading;

  const latest = () => qc.getQueryData<StudentFile>(KEY) ?? file;
  const patch = (change: (f: StudentFile) => StudentFile) =>
    qc.setQueryData<StudentFile>(KEY, (f) => (f ? change(f) : f));

  const setJourney: StudentStore["setJourney"] = (change) => {
    const journey = { ...latest().journey, ...change };
    patch((f) => ({ ...f, journey }));
    drafts.queue("journey", journey);
  };
  const setWork: StudentStore["setWork"] = (tool, content) => {
    patch((f) => ({ ...f, works: { ...f.works, [tool]: content } }));
    drafts.queue(tool, content);
  };
  const saveProject = async (project: MemoProject) => {
    try {
      await projectFn(project);
      patch((f) => ({ ...f, memo: { ...f.memo, project } }));
    } catch (e) {
      toast.error(tr((e as Error).message));
      throw e;
    }
  };
  const suggest: StudentStore["suggest"] = async (tool) => {
    setSuggesting(tool);
    try {
      await drafts.flush();
      const { content } = await suggestFn({ tool });
      setWork(tool, fillWork(latest().works[tool], content as object) as never);
      toast.success(tr("امتلأت الخانات الفارغة باقتراحات. راجعها وعدّلها."));
    } catch (e) {
      toast.error(tr((e as Error).message));
    } finally {
      setSuggesting(null);
    }
  };

  return (
    <Context.Provider
      value={{
        file,
        setJourney,
        setWork,
        saveProject,
        suggest,
        suggesting,
        tools: Object.fromEntries(
          STUDENT_TOOLS.map((t) => [t, workProgress(t, file.works[t])]),
        ) as Record<StudentTool, Progress>,
        chapters: memoProgress(file.memo),
        saveState: drafts.state,
        saveNow: () => void drafts.flush(),
      }}
    >
      {children}
    </Context.Provider>
  );
}

/** Whether a step is done: by its own work, by the supervisor's answer, or ticked by hand. */
export function stepDone(
  step: Step,
  store: Pick<StudentStore, "file" | "tools" | "chapters">,
  supervised: boolean,
): { done: boolean; part: Progress | null } {
  if (step.chapter) {
    const part = store.chapters[step.chapter];
    return { done: part.done === part.total, part };
  }
  if (step.tool) {
    const part = store.tools[step.tool];
    return { done: part.done === part.total, part };
  }
  if (step.supervisor && supervised) return { done: true, part: null };
  return { done: store.file.journey.stepsDone.includes(step.id), part: null };
}

export function pathProgress(
  store: Pick<StudentStore, "file" | "tools" | "chapters">,
  supervised: boolean,
) {
  const { path } = store.file.journey;
  if (!path) return { done: 0, total: 0, next: undefined as Step | undefined };
  // Becoming a company is an open door, not a duty: it does not hold the path back.
  const steps = stepsOf(path).filter((s) => !s.start);
  const left = steps.filter((s) => !stepDone(s, store, supervised).done);
  return { done: steps.length - left.length, total: steps.length, next: left[0] };
}
