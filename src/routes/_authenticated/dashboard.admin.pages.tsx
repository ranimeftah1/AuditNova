import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Eye, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { adminSwitchMyView } from "@/lib/admin.functions";
import { ACCOUNT_TYPE_LABELS, SUBTYPES } from "@/lib/admin-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/dashboard/admin/pages")({
  component: AdminPages,
});

type AccountType = "enterprise" | "professional" | "academic" | "investor";
type PageEntry = { path: string; name: string; who?: string };

const GROUPS: { title: string; note?: string; pages: PageEntry[] }[] = [
  {
    title: "صفحات عامة (بدون تسجيل دخول)",
    pages: [
      { path: "/", name: "الصفحة الرئيسية" },
      { path: "/features", name: "المميزات" },
      { path: "/pricing", name: "الأسعار" },
      { path: "/about", name: "من نحن" },
      { path: "/contact", name: "اتصل بنا" },
      { path: "/auth", name: "تسجيل الدخول / إنشاء حساب" },
      { path: "/reset-password", name: "إعادة تعيين كلمة السر" },
    ],
  },
  {
    title: "مشتركة بين كل الحسابات",
    pages: [
      { path: "/dashboard", name: "الرئيسية في لوحة التحكم" },
      { path: "/dashboard/ai-chat", name: "المساعد الذكي" },
      { path: "/dashboard/notifications", name: "الإشعارات" },
      { path: "/dashboard/messages", name: "الرسائل" },
    ],
  },
  {
    title: "الوحدة الجبائية (مؤسسة ومهني)",
    pages: [
      { path: "/dashboard/g50", name: "تصريح G50" },
      { path: "/dashboard/payroll", name: "الأجور" },
      { path: "/dashboard/invoices", name: "الفواتير" },
      { path: "/dashboard/scf", name: "النظام المحاسبي المالي SCF" },
      { path: "/dashboard/annual-tax", name: "التصريح السنوي" },
      { path: "/dashboard/legal-library", name: "المكتبة القانونية" },
    ],
  },
  {
    title: "حساب مؤسسة",
    pages: [
      { path: "/dashboard/startup", name: "فضاء المؤسسة الناشئة", who: "Startup" },
      { path: "/dashboard/cde", name: "مذكرة CDE", who: "Micro Enterprise" },
      { path: "/dashboard/sme", name: "فضاء المؤسسات الصغيرة والمتوسطة", who: "SME" },
      { path: "/dashboard/company", name: "ملف الشركة" },
      { path: "/dashboard/my-listings", name: "عروضي للمستثمرين" },
      { path: "/dashboard/audit", name: "التدقيق الذكي" },
      { path: "/dashboard/health", name: "الصحة المالية" },
      { path: "/dashboard/investment", name: "الاستثمار" },
      { path: "/dashboard/kpi", name: "مؤشرات الأداء" },
      { path: "/dashboard/risk", name: "المخاطر" },
      { path: "/dashboard/reports", name: "التقارير" },
    ],
  },
  {
    title: "حساب مهني",
    pages: [
      { path: "/dashboard/clients", name: "العملاء" },
      { path: "/dashboard/workspace", name: "فضاء العمل" },
      { path: "/dashboard/analysis", name: "التحليل" },
      { path: "/dashboard/compliance", name: "المطابقة" },
      { path: "/dashboard/appointments", name: "المواعيد" },
    ],
  },
  {
    title: "حساب أكاديمي",
    pages: [
      { path: "/dashboard/learning", name: "التعلم" },
      { path: "/dashboard/courses", name: "الدورات", who: "طالب" },
      { path: "/dashboard/quizzes", name: "الاختبارات", who: "طالب" },
      { path: "/dashboard/certificates", name: "الشهادات", who: "طالب" },
      { path: "/dashboard/progress", name: "التقدم", who: "طالب" },
      { path: "/dashboard/teaching", name: "التدريس (إنشاء الدورات)", who: "Professor" },
      { path: "/dashboard/enrollments", name: "طلبات التسجيل", who: "Professor" },
    ],
  },
  {
    title: "حساب مستثمر",
    pages: [
      { path: "/dashboard/discovery", name: "اكتشاف الشركات" },
      { path: "/dashboard/evaluation", name: "التقييم" },
    ],
  },
  {
    title: "أدوات الأدمين",
    pages: [
      { path: "/dashboard/admin", name: "لوحة الأدمين" },
      { path: "/dashboard/schema", name: "مخطط قاعدة البيانات" },
    ],
  },
];

/** Links in the sidebar whose page was never built (they show "Not found"). */
const MISSING = [
  { path: "/dashboard/documents", name: "المستندات", where: "كل الحسابات" },
  { path: "/dashboard/comparison", name: "المقارنة", where: "مستثمر" },
  { path: "/dashboard/diligence", name: "العناية الواجبة", where: "مستثمر" },
  { path: "/dashboard/portfolio", name: "المحفظة", where: "مستثمر" },
];

function AdminPages() {
  return (
    <div className="space-y-4">
      <SwitchView />
      <div className="grid md:grid-cols-2 gap-3">
        {GROUPS.map((g) => (
          <Card key={g.title}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{g.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {g.pages.map((p) => (
                <a
                  key={p.path}
                  href={p.path}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    {p.name}
                    {p.who && (
                      <Badge variant="outline" className="text-[10px]">
                        {p.who}
                      </Badge>
                    )}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground" dir="ltr">
                    {p.path} <ExternalLink className="h-3 w-3" />
                  </span>
                </a>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="border-amber-300/60">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> روابط في القائمة الجانبية بدون صفحة
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="text-muted-foreground mb-2">
            هذه الروابط تظهر للمستخدمين لكن صفحاتها لم تُبنَ بعد. يمكن بناؤها أو إخفاؤها في طلب
            تعديل قادم.
          </p>
          {MISSING.map((m) => (
            <div key={m.path} className="flex justify-between px-2 py-1">
              <span>
                {m.name} <span className="text-muted-foreground">— {m.where}</span>
              </span>
              <span className="text-xs text-muted-foreground" dir="ltr">
                {m.path}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function SwitchView() {
  const switchFn = useTypedServerFn(adminSwitchMyView);
  const [type, setType] = useState<AccountType>("enterprise");
  const [subtype, setSubtype] = useState<string>("");
  const [current, setCurrent] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data } = await supabase
        .from("profiles")
        .select("account_type, account_subtype")
        .eq("id", auth.user.id)
        .maybeSingle();
      if (cancelled || !data) return;
      setType(data.account_type as AccountType);
      setSubtype(data.account_subtype ?? "");
      setCurrent(
        `${ACCOUNT_TYPE_LABELS[data.account_type] ?? data.account_type}${data.account_subtype ? ` · ${data.account_subtype}` : ""}`,
      );
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const apply = useMutation({
    mutationFn: () => switchFn({ account_type: type, account_subtype: subtype || null }),
    onSuccess: () => {
      toast.success("تم تغيير العرض. جارٍ إعادة التحميل…");
      window.location.assign("/dashboard");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Eye className="h-4 w-4 text-primary" /> تصفح المنصة كأي نوع حساب
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          يغيّر نوع حسابك أنت فقط، فتظهر لك القائمة الجانبية وصفحات ذلك النوع كما يراها المستخدم.
          تبقى أدمين دائماً، وتجد هذه اللوحة في القائمة الجانبية. عرضك الحالي:{" "}
          <strong>{current || "…"}</strong>
        </p>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="space-y-1.5 sm:w-48">
          <Label>نوع الحساب</Label>
          <Select
            value={type}
            onValueChange={(v) => {
              setType(v as AccountType);
              setSubtype("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:w-56">
          <Label>الصفة</Label>
          <Select
            value={subtype || "none"}
            onValueChange={(v) => setSubtype(v === "none" ? "" : v)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">—</SelectItem>
              {(SUBTYPES[type] ?? []).map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => apply.mutate()} disabled={apply.isPending}>
          تطبيق العرض
        </Button>
        <Button variant="ghost" asChild>
          <Link to="/dashboard">فتح لوحة التحكم</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
