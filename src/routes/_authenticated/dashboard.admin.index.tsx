import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Users,
  UserPlus,
  GraduationCap,
  FolderKanban,
  Bot,
  Bell,
  BookMarked,
  CreditCard,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { adminStats } from "@/lib/admin.functions";
import {
  ACCOUNT_TYPE_LABELS,
  ENROLLMENT_LABELS,
  PLAN_LABELS,
  STATUS_LABELS,
  label,
} from "@/lib/admin-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/")({
  component: AdminOverview,
});

function Stat({
  icon: Icon,
  title,
  value,
  hint,
  to,
}: {
  icon: LucideIcon;
  title: string;
  value: number | string;
  hint?: string;
  to?: string;
}) {
  const body = (
    <Card className="h-full transition-colors hover:border-primary/40">
      <CardContent className="p-4 flex items-start gap-3">
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold tabular-nums">{value}</p>
          {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
  return to ? <Link to={to as never}>{body}</Link> : body;
}

function Breakdown({
  title,
  data,
  labels,
}: {
  title: string;
  data: Record<string, number>;
  labels: Record<string, string>;
}) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, n]) => s + n, 0);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {entries.length === 0 && (
          <p className="text-sm text-muted-foreground">{tr("لا توجد بيانات بعد")}</p>
        )}
        {entries.map(([k, n]) => (
          <div key={k} className="space-y-1">
            <div className="flex justify-between text-sm">
              <span>{label(labels, k)}</span>
              <span className="tabular-nums text-muted-foreground">{n}</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary"
                style={{ width: `${total ? Math.round((n / total) * 100) : 0}%` }}
              />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function AdminOverview() {
  const statsFn = useTypedServerFn(adminStats);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => statsFn(),
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }
  if (error) return <p className="text-sm text-destructive">{tr((error as Error).message)}</p>;
  if (!data) return null;

  const activeSubs = data.subscriptions.byStatus.active ?? 0;
  const trialSubs = data.subscriptions.byStatus.trialing ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat
          icon={Users}
          title={tr("المستخدمون")}
          value={data.users.total}
          to="/dashboard/admin/users"
        />
        <Stat icon={UserPlus} title={tr("جدد هذا الأسبوع")} value={data.users.newThisWeek} />
        <Stat
          icon={CreditCard}
          title={tr("اشتراكات نشطة")}
          value={activeSubs}
          hint={tr("{{v0}} في الفترة التجريبية", { v0: trialSubs })}
          to="/dashboard/admin/users"
        />
        <Stat
          icon={GraduationCap}
          title={tr("الدورات")}
          value={data.courses.total}
          hint={tr("{{v0}} منشورة", { v0: data.courses.published })}
          to="/dashboard/admin/courses"
        />
        <Stat
          icon={FolderKanban}
          title={tr("عروض الشركات")}
          value={data.listings.total}
          hint={tr("{{v0}} منشورة", { v0: data.listings.published })}
          to="/dashboard/admin/content"
        />
        <Stat
          icon={BookMarked}
          title={tr("المكتبة القانونية")}
          value={data.legalDocs.total}
          hint={tr("{{v0}} منشورة", { v0: data.legalDocs.published })}
          to="/dashboard/admin/content"
        />
        <Stat
          icon={Bot}
          title={tr("محادثات الذكاء الاصطناعي")}
          value={data.chat.threads}
          hint={tr("{{v0}} رسالة", { v0: data.chat.messages })}
        />
        <Stat
          icon={Bell}
          title={tr("الإشعارات")}
          value={data.notifications.total}
          hint={tr("{{v0}} غير مقروءة", { v0: data.notifications.unread })}
          to="/dashboard/admin/notifications"
        />
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
        <Breakdown
          title={tr("المستخدمون حسب نوع الحساب")}
          data={data.users.byType}
          labels={ACCOUNT_TYPE_LABELS}
        />
        <Breakdown
          title={tr("الاشتراكات حسب الحالة")}
          data={data.subscriptions.byStatus}
          labels={STATUS_LABELS}
        />
        <Breakdown
          title={tr("الاشتراكات حسب الخطة")}
          data={data.subscriptions.byPlan}
          labels={PLAN_LABELS}
        />
        <Breakdown
          title={tr("التسجيل في الدورات")}
          data={data.enrollments}
          labels={ENROLLMENT_LABELS}
        />
      </div>
    </div>
  );
}
