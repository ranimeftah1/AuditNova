import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { ensureCdeAccount } from "@/lib/enterprise-access";
import { MemoHub } from "@/components/memo/MemoHub";
import { MemoProvider } from "@/components/memo/memo-context";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/cde")({
  beforeLoad: ensureCdeAccount,
  head: () => ({
    meta: [{ title: tr("مذكرة CDE — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: CdeLayout,
});

function CdeLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <MemoProvider
      loading={
        <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      }
      failed={(retry) => (
        <div role="alert" className="mx-auto max-w-xl space-y-3 p-6">
          <p>{tr("تعذّر فتح المذكرة. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
          <Button onClick={retry}>{tr("حاول مرة أخرى")}</Button>
        </div>
      )}
    >
      {path.replace(/\/$/, "") === "/dashboard/cde" ? <MemoHub /> : <Outlet />}
    </MemoProvider>
  );
}
