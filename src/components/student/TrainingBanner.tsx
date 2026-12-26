import { Link, useRouterState } from "@tanstack/react-router";
import { TRAINING_PAGES } from "@/lib/training-mode";
import { tr } from "@/lib/tr";

/** On the tax pages of a student: these records are an exercise. */
export function TrainingBanner({ enabled }: { enabled: boolean }) {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  if (!enabled || !TRAINING_PAGES.includes(path)) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-warning/40 bg-warning/15 px-4 py-2 text-sm">
      <p>{tr("مؤسسة تدريبية: ما تسجله هنا للتعلّم، ولا يصل إلى أي إدارة.")}</p>
      <Link to="/dashboard/training" className="font-semibold underline">
        {tr("عد إلى وثائق الشهر")}
      </Link>
    </div>
  );
}
