import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  FolderKanban,
  Megaphone,
  Mail,
  Map,
  ShieldCheck,
  CreditCard,
  FileCheck2,
} from "lucide-react";
import { ensureAdmin } from "@/lib/admin-access";
import { adminListContactMessages } from "@/lib/contact.functions";
import { adminSubscriptions } from "@/lib/subscription.functions";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { cn } from "@/lib/utils";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin")({
  beforeLoad: ensureAdmin,
  head: () => ({
    meta: [{ title: tr("لوحة الأدمين — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

const TABS = trDeep([
  { to: "/dashboard/admin", label: "نظرة عامة", icon: LayoutDashboard },
  { to: "/dashboard/admin/users", label: "المستخدمون", icon: Users },
  { to: "/dashboard/admin/subscriptions", label: "الاشتراكات", icon: CreditCard },
  { to: "/dashboard/admin/courses", label: "الدورات", icon: GraduationCap },
  { to: "/dashboard/admin/content", label: "المحتوى", icon: FolderKanban },
  { to: "/dashboard/admin/messages", label: "الرسائل", icon: Mail },
  { to: "/dashboard/admin/notifications", label: "الإشعارات", icon: Megaphone },
  { to: "/dashboard/admin/publisher", label: "الناشر والتعهد", icon: FileCheck2 },
  { to: "/dashboard/admin/pages", label: "صفحات المنصة", icon: Map },
] as const);

function AdminLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") });
  const messagesFn = useTypedServerFn(adminListContactMessages);
  const { data: messages } = useQuery({
    queryKey: ["admin-messages"],
    queryFn: () => messagesFn(),
  });
  const requestsFn = useTypedServerFn(adminSubscriptions);
  const { data: requests } = useQuery({
    queryKey: ["admin-subscriptions"],
    queryFn: () => requestsFn(),
  });
  const waiting: Record<string, number> = {
    "/dashboard/admin/messages": messages?.filter((m) => !m.handled_at).length ?? 0,
    "/dashboard/admin/subscriptions":
      requests?.requests.filter((r) => r.status === "pending").length ?? 0,
  };
  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">{tr("لوحة الأدمين")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr("التحكم العام في المنصة: المستخدمون، المحتوى، الإشعارات والصفحات")}
          </p>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b pb-px">
        {TABS.map((t) => {
          const active = path === t.to;
          return (
            <Link
              key={t.to}
              to={t.to}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px transition-colors",
                active
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="h-4 w-4" />
              {t.label}
              {waiting[t.to] > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground tabular-nums">
                  {waiting[t.to]}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <Outlet />
    </div>
  );
}
