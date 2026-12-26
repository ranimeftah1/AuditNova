import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageSquareText } from "lucide-react";
import { countdown } from "@/components/student/StudentCards";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PATHS } from "@/lib/student/paths";
import { answerSupervision, mySupervision } from "@/lib/supervision.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/supervision")({
  head: () => ({
    meta: [{ title: tr("الإشراف — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: SupervisionPage,
});

function SupervisionPage() {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  return path === "/dashboard/supervision" ? <Supervision /> : <Outlet />;
}

function Supervision() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(mySupervision);
  const answerFn = useTypedServerFn(answerSupervision);
  const { data, isError, refetch } = useQuery({
    queryKey: ["my-supervision"],
    queryFn: () => listFn(),
  });
  const answer = useMutation({
    mutationFn: (a: { id: string; accept: boolean }) => answerFn(a),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-supervision"] }),
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold">{tr("الإشراف")}</h1>
        <p className="mt-1 text-muted-foreground">
          {tr("المذكرات التي تتابعها: تقرأ كل جزء وتترك ملاحظتك عليه.")}
        </p>
      </header>
      {isError ? (
        <div role="alert" className="space-y-3">
          <p>{tr("تعذّر التحميل. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
          <Button onClick={() => void refetch()}>{tr("حاول مرة أخرى")}</Button>
        </div>
      ) : !data ? (
        <Skeleton className="h-40 w-full rounded-2xl" />
      ) : (
        <>
          {data.invitations.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold">{tr("دعوات تنتظر جوابك")}</h2>
              <ul className="space-y-2">
                {data.invitations.map((i) => (
                  <li
                    key={i.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-primary/5 p-4"
                  >
                    <p>{tr("{{v0}} يدعوك للإشراف على مذكرته.", { v0: `\u2068${i.name}\u2069` })}</p>
                    <div className="flex gap-2">
                      <Button
                        disabled={answer.isPending}
                        onClick={() => answer.mutate({ id: i.id, accept: true })}
                      >
                        {tr("اقبل الإشراف")}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={answer.isPending}
                        onClick={() => answer.mutate({ id: i.id, accept: false })}
                      >
                        {tr("اعتذر")}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.memos.length > 0 ? (
            <ul className="grid gap-4 md:grid-cols-2">
              {data.memos.map((m) => {
                const left = m.defenseOn ? countdown(m.defenseOn) : null;
                return (
                  <li key={m.ownerId}>
                    <Link
                      to="/dashboard/supervision/$ownerId"
                      params={{ ownerId: m.ownerId }}
                      className="flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex-1">
                        <h2 className="text-lg font-bold" dir="auto">
                          {m.title || tr("لم يكتب العنوان بعد")}
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          <bdi>{m.name}</bdi> — {tr(PATHS[m.path].name)}
                        </p>
                        {m.university && (
                          <p className="text-sm text-muted-foreground" dir="auto">
                            {m.university}
                          </p>
                        )}
                      </div>
                      <div
                        role="progressbar"
                        aria-label={tr("ما كُتب من الملف")}
                        aria-valuemin={0}
                        aria-valuemax={m.total}
                        aria-valuenow={m.done}
                        className="h-2 overflow-hidden rounded-full bg-muted"
                      >
                        <span
                          className="block h-full rounded-full bg-primary"
                          style={{ width: `${m.total ? (m.done / m.total) * 100 : 0}%` }}
                        />
                      </div>
                      <p className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                        <span className="text-muted-foreground">
                          {tr("{{v0}} من {{v1}} خانة مكتوبة", { v0: m.done, v1: m.total })}
                        </span>
                        {m.openComments > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <MessageSquareText className="h-4 w-4" aria-hidden />
                            {tr("{{v0}} ملاحظات لم تُعالج", { v0: m.openComments })}
                          </span>
                        )}
                        {left && (
                          <span className={cn(left.soon && "font-semibold text-destructive")}>
                            {tr("المناقشة: {{v0}}", { v0: left.text })}
                          </span>
                        )}
                      </p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            data.invitations.length === 0 && (
              <section className="rounded-2xl border border-dashed p-8 text-center">
                <p className="font-semibold">{tr("لا توجد مذكرات تشرف عليها بعد.")}</p>
                <p className="mx-auto mt-1 max-w-lg text-muted-foreground">
                  {tr(
                    "يدعوك الطالب ببريدك من صفحة «مسار التخرج»، فتظهر دعوته هنا. لا يصل إلى ملفه أحد لم يدعه.",
                  )}
                </p>
              </section>
            )
          )}
        </>
      )}
    </div>
  );
}
