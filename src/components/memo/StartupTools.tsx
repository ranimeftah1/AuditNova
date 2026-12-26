import { useState } from "react";
import { Printer } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FinancialPlanBuilder } from "@/components/FinancialPlanBuilder";
import { BmcCanvas } from "@/components/memo/BmcCanvas";
import { ExtraParagraphs } from "@/components/memo/ExtraParagraphs";
import { ProjectCard } from "@/components/memo/ProjectCard";
import { SaveNote } from "@/components/memo/SaveNote";
import { SuggestButton } from "@/components/memo/SuggestButton";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { draftsSettled, useDrafts } from "@/hooks/use-drafts";
import type { MemoProject } from "@/lib/cde.functions";
import { emptyFinancialPlan, fillEmptyPlan, type FinancialPlanInput } from "@/lib/financial-plan";
import {
  generateFinancialPlanDraft,
  getFinancialPlan,
  saveFinancialPlan,
} from "@/lib/financial-plan.functions";
import { fillEmpty, planProgress, progressOf, type MemoContent } from "@/lib/memo/content";
import {
  getStartupCanvas,
  saveStartupCanvas,
  saveStartupProject,
  suggestStartupCanvas,
} from "@/lib/startup.functions";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

type CanvasData = { project: MemoProject; content: MemoContent["bmc"] };
const CANVAS = ["startup-canvas"];
const PLAN = ["startup-plan"];
const ONCE = {
  staleTime: Infinity,
  gcTime: 0,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
} as const;

function useCanvas() {
  const qc = useQueryClient();
  const getFn = useTypedServerFn(getStartupCanvas);
  const projectFn = useTypedServerFn(saveStartupProject);
  const query = useQuery({
    queryKey: CANVAS,
    queryFn: async () => {
      await draftsSettled();
      return getFn();
    },
    ...ONCE,
  });
  const patch = (change: Partial<CanvasData>) =>
    qc.setQueryData<CanvasData>(CANVAS, (d) => (d ? { ...d, ...change } : d));
  const saveProject = async (project: MemoProject) => {
    try {
      await projectFn(project);
      patch({ project });
    } catch (e) {
      toast.error(tr((e as Error).message));
      throw e;
    }
  };
  return { ...query, patch, saveProject, latest: () => qc.getQueryData<CanvasData>(CANVAS) };
}

const isReady = (p: MemoProject) => p.title.length >= 2 && p.summary.length >= 20;

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3">
      <p>{tr("تعذّر فتح هذه الأداة. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
      <Button onClick={onRetry}>{tr("حاول مرة أخرى")}</Button>
    </div>
  );
}

function useSuggest(run: () => Promise<void>) {
  const [pending, setPending] = useState(false);
  return {
    pending,
    ask: async () => {
      setPending(true);
      try {
        await run();
        toast.success(tr("امتلأت الخانات الفارغة باقتراحات. راجعها وعدّلها."));
      } catch (e) {
        toast.error(tr((e as Error).message));
      } finally {
        setPending(false);
      }
    },
  };
}

/** The business model canvas of a startup. */
export function StartupCanvas() {
  const canvas = useCanvas();
  const saveFn = useTypedServerFn(saveStartupCanvas);
  const suggestFn = useTypedServerFn(suggestStartupCanvas);
  const drafts = useDrafts<"bmc">((_, content) =>
    saveFn({ content: content as MemoContent["bmc"] }),
  );
  const set = (content: MemoContent["bmc"]) => {
    canvas.patch({ content });
    drafts.queue("bmc", content);
  };
  const suggest = useSuggest(async () => {
    await drafts.flush();
    const { content } = await suggestFn();
    const mine = canvas.latest()?.content;
    if (mine) set(fillEmpty("bmc", mine, content));
  });

  if (canvas.isError) return <Failed onRetry={() => void canvas.refetch()} />;
  if (!canvas.data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  const { project, content } = canvas.data;
  const { done, total } = progressOf("bmc", content);

  return (
    <div className="space-y-5">
      <ProjectCard project={project} onSave={canvas.saveProject} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {tr("{{v0}} من {{v1}} خانات", { v0: done, v1: total })}
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={done === 0}
            onClick={() =>
              void import("@/components/memo/print-memo").then((m) =>
                m.printCanvas(project.title || tr("مذكرة مشروع"), content),
              )
            }
          >
            <Printer className="me-1 h-4 w-4" /> {tr("اطبع")}
          </Button>
          <SaveNote state={drafts.state} onRetry={() => void drafts.flush()} />
        </div>
        <SuggestButton
          full={done === total}
          ready={isReady(project)}
          pending={suggest.pending}
          onSuggest={() => void suggest.ask()}
        />
      </div>
      <BmcCanvas content={content} onChange={set} />
      <ExtraParagraphs extra={content.extra} onChange={(extra) => set({ ...content, extra })} />
    </div>
  );
}

/** The financial plan of a startup: same project card, same tables as in the memo. */
export function StartupFinancialPlan() {
  const qc = useQueryClient();
  const canvas = useCanvas();
  const getFn = useTypedServerFn(getFinancialPlan);
  const saveFn = useTypedServerFn(saveFinancialPlan);
  const draftFn = useTypedServerFn(generateFinancialPlanDraft);
  const [blank] = useState(emptyFinancialPlan);
  const plan = useQuery({
    queryKey: PLAN,
    queryFn: async () => {
      await draftsSettled();
      return (await getFn()).plan as FinancialPlanInput | null;
    },
    ...ONCE,
  });
  const drafts = useDrafts<"plan">((_, value) => saveFn(value as FinancialPlanInput));
  const set = (value: FinancialPlanInput) => {
    const named = { ...value, projectTitle: canvas.latest()?.project.title || value.projectTitle };
    qc.setQueryData(PLAN, named);
    drafts.queue("plan", named);
  };
  const suggest = useSuggest(async () => {
    const project = canvas.latest()?.project;
    if (!project) return;
    const { plan: draft } = await draftFn({
      projectTitle: project.title,
      projectSummary: project.summary,
    });
    set(fillEmptyPlan(qc.getQueryData<FinancialPlanInput | null>(PLAN) ?? blank, draft));
  });

  if (canvas.isError || plan.isError) {
    return (
      <Failed
        onRetry={() => {
          void canvas.refetch();
          void plan.refetch();
        }}
      />
    );
  }
  if (!canvas.data || plan.data === undefined)
    return <Skeleton className="h-96 w-full rounded-2xl" />;
  const { project } = canvas.data;
  const { done, total } = planProgress(plan.data);

  return (
    <div className="space-y-5">
      <ProjectCard
        // A plan made before the canvas already carries the name of the project.
        project={{ ...project, title: project.title || (plan.data?.projectTitle ?? "") }}
        onSave={canvas.saveProject}
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SaveNote state={drafts.state} onRetry={() => void drafts.flush()} />
        <SuggestButton
          full={done === total}
          ready={isReady(project)}
          pending={suggest.pending}
          onSuggest={() => void suggest.ask()}
        />
      </div>
      <FinancialPlanBuilder plan={plan.data ?? blank} onChange={set} />
    </div>
  );
}
