import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Eye, Users, Trash2 } from "lucide-react";
import { clearAccountCache, getAccount } from "@/lib/session";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { adminSwitchMyView } from "@/lib/admin.functions";
import { adminDeleteDemo, adminDemoStatus, adminSeedDemo } from "@/lib/demo.functions";
import { ACCOUNT_TYPE_LABELS, SUBTYPES } from "@/lib/admin-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/pages")({
  component: AdminPages,
});

type AccountType = "enterprise" | "professional" | "academic" | "investor";
type PageEntry = { path: string; name: string; who?: string };

const GROUPS: { title: string; note?: string; pages: PageEntry[] }[] = trDeep([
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
      { path: "/dashboard/documents", name: "المستندات (خزنة ومشاركة وطلبات المستثمرين)" },
    ],
  },
  {
    title: "الوحدة الجبائية (مؤسسة ومهني)",
    pages: [
      { path: "/dashboard/g50", name: "تصريح G50" },
      { path: "/dashboard/payroll", name: "الأجور" },
      { path: "/dashboard/invoices", name: "الفواتير" },
      { path: "/dashboard/scf", name: "النظام المحاسبي المالي SCF" },
      { path: "/dashboard/annual-tax", name: "الضريبة السنوية على الربح" },
      { path: "/dashboard/ifu", name: "الضريبة الجزافية IFU" },
      { path: "/dashboard/deadlines", name: "الآجال (وآجال الزبائن للمحاسب)" },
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
      { path: "/dashboard/clients", name: "الزبائن" },
      { path: "/dashboard/workspace", name: "فضاء العمل" },
      { path: "/dashboard/analysis", name: "التحليل" },
      { path: "/dashboard/compliance", name: "المطابقة" },
      { path: "/dashboard/appointments", name: "المواعيد" },
    ],
  },
  {
    title: "حساب أكاديمي",
    pages: [
      { path: "/dashboard/graduation", name: "مسار التخرج", who: "طالب" },
      { path: "/dashboard/practice", name: "التمارين", who: "طالب" },
      { path: "/dashboard/training", name: "المؤسسة التدريبية", who: "طالب" },
      { path: "/dashboard/learning", name: "التعلم" },
      { path: "/dashboard/courses", name: "الدورات", who: "طالب" },
      { path: "/dashboard/quizzes", name: "الاختبارات", who: "طالب" },
      { path: "/dashboard/certificates", name: "الشهادات", who: "طالب" },
      { path: "/dashboard/progress", name: "التقدم", who: "طالب" },
      { path: "/dashboard/supervision", name: "الإشراف على المذكرات", who: "Professor" },
      { path: "/dashboard/teaching", name: "التدريس (إنشاء الدورات)", who: "Professor" },
      { path: "/dashboard/enrollments", name: "طلبات التسجيل", who: "Professor" },
    ],
  },
  {
    title: "حساب مستثمر",
    pages: [
      { path: "/dashboard/discovery", name: "اكتشاف الشركات" },
      { path: "/dashboard/evaluation", name: "التقييم" },
      { path: "/dashboard/comparison", name: "مقارنة الفرص" },
      { path: "/dashboard/diligence", name: "العناية الواجبة" },
      { path: "/dashboard/portfolio", name: "المحفظة" },
    ],
  },
  {
    title: "أدوات الأدمين",
    pages: [
      { path: "/dashboard/admin", name: "لوحة الأدمين" },
      { path: "/dashboard/schema", name: "مخطط قاعدة البيانات" },
    ],
  },
]);

function AdminPages() {
  return (
    <div className="space-y-4">
      <DemoAccounts />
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
      const data = (await getAccount())?.profile;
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
      toast.success(tr("تم تغيير العرض. جارٍ إعادة التحميل…"));
      clearAccountCache();
      window.location.assign("/dashboard");
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Eye className="h-4 w-4 text-primary" /> {tr("تصفح المنصة كأي نوع حساب")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {tr(
            "يغيّر نوع حسابك أنت فقط، فتظهر لك القائمة الجانبية وصفحات ذلك النوع كما يراها المستخدم. تبقى أدمين دائماً، وتجد هذه اللوحة في القائمة الجانبية. عرضك الحالي:",
          )}{" "}
          <strong>{current || "…"}</strong>
        </p>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="space-y-1.5 sm:w-48">
          <Label>{tr("نوع الحساب")}</Label>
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
          <Label>{tr("الصفة")}</Label>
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
          {tr("تطبيق العرض")}
        </Button>
        <Button variant="ghost" asChild>
          <Link to="/dashboard">{tr("فتح لوحة التحكم")}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function DemoAccounts() {
  const qc = useQueryClient();
  const statusFn = useTypedServerFn(adminDemoStatus);
  const seedFn = useTypedServerFn(adminSeedDemo);
  const deleteFn = useTypedServerFn(adminDeleteDemo);
  const [password, setPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status = useQuery({ queryKey: ["admin-demo"], queryFn: () => statusFn() });
  const anyExists = (status.data ?? []).some((a) => a.exists);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-demo"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
    qc.invalidateQueries({ queryKey: ["admin-users"] });
  };
  const seed = useMutation({
    mutationFn: () => {
      if (password.length < 8) throw new Error(tr("كلمة السر: 8 أحرف على الأقل"));
      return seedFn({ password });
    },
    onSuccess: (r) => {
      toast.success(tr("تم إنشاء {{v0}} حسابات تجريبية ببياناتها", { v0: r.created }));
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const remove = useMutation({
    mutationFn: () => deleteFn(),
    onSuccess: (r) => {
      toast.success(tr("تم حذف {{v0}} حسابات تجريبية وكل بياناتها", { v0: r.deleted }));
      setConfirmDelete(false);
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" /> {tr("حسابات العرض (للفيديو ولجنة اللابل)")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {tr(
            "ستة حسابات وهمية، واحد لكل دور، مملوءة ببيانات جزائرية واقعية: فواتير، كشوف أجور، مستندات، عرض استثمار، زبائن ومواعيد، دورة واختبار وشهادة، فرص للمقارنة، عناية واجبة ومحفظة. كلها بنفس كلمة السر التي تختارها هنا، ويمكن حذفها كاملة بزر.",
          )}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-md border divide-y text-sm">
          {(status.data ?? []).map((a) => (
            <div key={a.key} className="flex items-center justify-between gap-2 px-3 py-2">
              <span>{tr(a.label)}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground" dir="ltr">
                  {a.email}
                </span>
                <Badge variant={a.exists ? "default" : "outline"} className="text-[10px]">
                  {a.exists ? tr("موجود") : tr("غير موجود")}
                </Badge>
              </span>
            </div>
          ))}
          {status.isLoading && (
            <p className="px-3 py-2 text-muted-foreground">{tr("جارٍ التحميل…")}</p>
          )}
          {status.error && (
            <p className="px-3 py-2 text-destructive">{tr((status.error as Error).message)}</p>
          )}
        </div>
        {!anyExists ? (
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1.5 sm:w-64">
              <Label htmlFor="demo-pw">{tr("كلمة سر الحسابات التجريبية")}</Label>
              <Input
                id="demo-pw"
                type="text"
                dir="ltr"
                autoComplete="off"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tr("8 أحرف على الأقل")}
              />
            </div>
            <Button onClick={() => seed.mutate()} disabled={seed.isPending || status.isLoading}>
              {seed.isPending ? tr("جارٍ الإنشاء…") : tr("إنشاء حسابات العرض")}
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={() => setConfirmDelete(true)}
            disabled={remove.isPending}
          >
            <Trash2 className="h-4 w-4 me-1 text-destructive" /> {tr("حذف حسابات العرض")}
          </Button>
        )}
      </CardContent>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-start">
              {tr("حذف حسابات العرض الستة؟")}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start">
              {tr(
                "تُحذف الحسابات التجريبية وكل بياناتها نهائياً (الفواتير، الدورة، الرسائل…). حسابات المستخدمين الحقيقيين لا تُمس.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => remove.mutate()}
            >
              {tr("حذف حسابات العرض")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
