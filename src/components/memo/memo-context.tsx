import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { draftsSettled, useDrafts, type SaveState } from "@/hooks/use-drafts";
import {
  getMemo,
  saveMemoPart,
  saveMemoProject,
  suggestMemoPart,
  type Memo,
  type MemoProject,
} from "@/lib/cde.functions";
import { fillEmptyPlan, type FinancialPlanInput } from "@/lib/financial-plan";
import { generateFinancialPlanDraft, saveFinancialPlan } from "@/lib/financial-plan.functions";
import {
  fillEmpty,
  MEMO_CHAPTERS,
  planProgress,
  progressOf,
  type MemoChapter,
  type MemoContent,
  type MemoPart,
} from "@/lib/memo/content";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

const KEY = ["memo"];

type MemoStore = {
  memo: Memo;
  setPart: <K extends MemoPart>(part: K, content: MemoContent[K]) => void;
  setPlan: (plan: FinancialPlanInput) => void;
  saveProject: (project: MemoProject) => Promise<void>;
  suggest: (chapter: MemoChapter) => Promise<void>;
  /** The chapter the assistant is writing for, if any. */
  suggesting: MemoChapter | null;
  progress: Record<MemoChapter, { done: number; total: number }>;
  saveState: SaveState;
  saveNow: () => void;
};

const Context = createContext<MemoStore | null>(null);

export function useProjectMemo(): MemoStore {
  const store = useContext(Context);
  if (!store) throw new Error("useProjectMemo outside the memo");
  return store;
}

export function memoProgress(memo: Memo): MemoStore["progress"] {
  return Object.fromEntries(
    MEMO_CHAPTERS.map((c) => [
      c,
      c === "financial" ? planProgress(memo.plan) : progressOf(c, memo.parts[c]),
    ]),
  ) as MemoStore["progress"];
}

/**
 * The whole memo, shared by its pages. What is typed goes to the screen at once and
 * is saved a moment later, so moving between the tools never waits or loses anything.
 */
export function MemoProvider({
  loading,
  failed,
  children,
}: {
  loading: ReactNode;
  failed: (retry: () => void) => ReactNode;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const getFn = useTypedServerFn(getMemo);
  const partFn = useTypedServerFn(saveMemoPart);
  const projectFn = useTypedServerFn(saveMemoProject);
  const planFn = useTypedServerFn(saveFinancialPlan);
  const suggestFn = useTypedServerFn(suggestMemoPart);
  const planDraftFn = useTypedServerFn(generateFinancialPlanDraft);
  const [suggesting, setSuggesting] = useState<MemoChapter | null>(null);

  const {
    data: memo,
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
  const drafts = useDrafts<MemoChapter>((key, value) =>
    key === "financial"
      ? planFn(value as FinancialPlanInput)
      : partFn({ part: key, content: value }),
  );

  if (isError) return failed(() => void refetch());
  if (!memo) return loading;

  const patch = (change: (m: Memo) => Memo) =>
    qc.setQueryData<Memo>(KEY, (m) => (m ? change(m) : m));
  const latest = () => qc.getQueryData<Memo>(KEY) ?? memo;

  const setPart: MemoStore["setPart"] = (part, content) => {
    patch((m) => ({ ...m, parts: { ...m.parts, [part]: content } }));
    drafts.queue(part, content);
  };
  const setPlan = (plan: FinancialPlanInput) => {
    const named = { ...plan, projectTitle: latest().project.title };
    patch((m) => ({ ...m, plan: named }));
    drafts.queue("financial", named);
  };

  const saveProject = async (project: MemoProject) => {
    try {
      await projectFn(project);
      patch((m) => ({ ...m, project }));
    } catch (e) {
      toast.error(tr((e as Error).message));
      throw e;
    }
  };

  const suggest = async (chapter: MemoChapter) => {
    setSuggesting(chapter);
    try {
      await drafts.flush();
      if (chapter === "financial") {
        const { project } = latest();
        const { plan } = await planDraftFn({
          projectTitle: project.title,
          projectSummary: project.summary,
        });
        const { emptyFinancialPlan } = await import("@/lib/financial-plan");
        setPlan(fillEmptyPlan(latest().plan ?? emptyFinancialPlan(), plan));
      } else {
        const { content } = await suggestFn({ part: chapter });
        setPart(chapter, fillEmpty(chapter, latest().parts[chapter], content as never));
      }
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
        memo,
        setPart,
        setPlan,
        saveProject,
        suggest,
        suggesting,
        progress: memoProgress(memo),
        saveState: drafts.state,
        saveNow: () => void drafts.flush(),
      }}
    >
      {children}
    </Context.Provider>
  );
}
