import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { NextDeadlines } from "@/components/deadlines/NextDeadlines";
import { getAccount } from "@/lib/session";
import { isStartup, isMicroEnterprise, isSme } from "@/lib/enterprise-access";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { getDashboardStats } from "@/lib/dashboard.functions";
import { Card, CardContent, CardHeader, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Bot,
  FileText,
  ShieldAlert,
  TrendingUp,
  Building2,
  Gauge,
  Users,
  Briefcase,
  Scale,
  BookOpen,
  GraduationCap,
  Search,
  FolderKanban,
  ArrowUpRight,
  Calculator,
  CheckCircle2,
  Circle,
  Receipt,
  Clock,
  Rocket,
  BookMarked,
  Grid3x3,
  Wallet,
  Milestone,
  Target,
  Store,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { tr, trDeep } from "@/lib/tr";

type AccountType = "enterprise" | "professional" | "academic" | "investor";
type Profile = {
  first_name: string | null;
  last_name: string | null;
  account_type: AccountType;
  account_subtype: string | null;
};

export const Route = createFileRoute("/_authenticated/dashboard/")({
  component: DashboardHome,
});

type Stat = { label: string; value: string; hint: string; icon: LucideIcon };
type Action = { title: string; desc: string; to: string; icon: LucideIcon };

const ASSISTANT: Action = {
  title: "المساعد الذكي",
  desc: "اسأل عن المحاسبة والجباية، ويذكر لك المرجع.",
  to: "/dashboard/ai-chat",
  icon: Bot,
};

const CONTENT: Record<
  AccountType | "academicProfessor" | "enterpriseMicro" | "enterpriseStartup" | "enterpriseSme",
  { tagline: string; stats: Stat[]; actions: Action[] }
> = trDeep({
  enterpriseStartup: {
    tagline: "جهّز ملفك أمام اللجنة والمستثمر، وتابع أرقامك كل شهر.",
    stats: [
      { label: "درجة الجاهزية", value: "—", hint: "أجرِ التقييم الذاتي", icon: Gauge },
      { label: "مدة السيولة المتبقية", value: "—", hint: "أضف فترة مالية", icon: TrendingUp },
      { label: "تنبيهات المخاطر", value: "0", hint: "لا تنبيهات حالياً", icon: ShieldAlert },
      { label: "بنود امتثال لم تكتمل", value: "0", hint: "لا تنبيهات مفتوحة", icon: Scale },
    ],
    actions: [
      {
        title: "أدوات المؤسسة الناشئة",
        desc: "الجاهزية، المستثمر، المؤشرات والوسم.",
        to: "/dashboard/startup",
        icon: Rocket,
      },
      {
        title: "نموذج العمل",
        desc: "تسعة أقسام على صفحة واحدة.",
        to: "/dashboard/startup/bmc",
        icon: Grid3x3,
      },
      {
        title: "الخطة المالية لخمس سنوات",
        desc: "النتائج، التدفقات ونقطة التعادل.",
        to: "/dashboard/startup/financial",
        icon: Wallet,
      },
      {
        title: "الفواتير",
        desc: "فاتورة كاملة البيانات، ومعها قيدها المحاسبي.",
        to: "/dashboard/invoices",
        icon: Receipt,
      },
    ],
  },
  enterpriseMicro: {
    tagline: "من مذكرة المشروع إلى أول فاتورة وأول تصريح.",
    stats: [
      { label: "أجزاء المذكرة", value: "—", hint: "ابدأ أول جزء", icon: BookMarked },
      { label: "فواتير هذا الشهر", value: "0", hint: "سجّل فاتورة", icon: Receipt },
      { label: "درجة النضج", value: "—", hint: "قيّم مؤسستك", icon: Gauge },
      { label: "التقارير", value: "0", hint: "أنشئ أول تقرير", icon: FileText },
    ],
    actions: [
      {
        title: "مذكرة CDE",
        desc: "ستة أجزاء، من السوق إلى الخطة المالية.",
        to: "/dashboard/cde",
        icon: BookMarked,
      },
      {
        title: "الفواتير",
        desc: "فاتورة كاملة البيانات، ومعها قيدها المحاسبي.",
        to: "/dashboard/invoices",
        icon: Receipt,
      },
      {
        title: "الخطة المالية لخمس سنوات",
        desc: "النتائج، التدفقات ونقطة التعادل.",
        to: "/dashboard/cde/financial",
        icon: Wallet,
      },
      ASSISTANT,
    ],
  },
  enterpriseSme: {
    tagline: "الفواتير والأجور والتصريحات والمؤشرات، ومحاسبك على نفس الملف.",
    stats: [
      { label: "تقارير التدقيق", value: "0", hint: "سجّل أول مهمة تدقيق", icon: FileText },
      { label: "تنبيهات المخاطر", value: "0", hint: "لا تنبيهات حالياً", icon: ShieldAlert },
      { label: "درجة الرقابة", value: "—", hint: "قيّم الرقابة الداخلية", icon: Gauge },
      { label: "آجال قريبة أو متأخرة", value: "0", hint: "خلال 10 أيام", icon: Scale },
    ],
    actions: [
      {
        title: "الفواتير",
        desc: "فاتورة كاملة البيانات، ومعها قيدها المحاسبي.",
        to: "/dashboard/invoices",
        icon: Receipt,
      },
      {
        title: "تصريح G50",
        desc: "الأرقام من فواتيرك وأجورك.",
        to: "/dashboard/g50",
        icon: Calculator,
      },
      {
        title: "أدوات المؤسسة",
        desc: "المخاطر، المؤشرات والرقابة الداخلية.",
        to: "/dashboard/sme",
        icon: Briefcase,
      },
      ASSISTANT,
    ],
  },
  enterprise: {
    tagline: "الفواتير والأجور والتصريحات والمؤشرات من مكان واحد.",
    stats: [
      { label: "درجة النضج", value: "—", hint: "ابدأ التقييم الذاتي", icon: Gauge },
      { label: "المخاطر النشطة", value: "0", hint: "لا توجد مخاطر مسجّلة", icon: ShieldAlert },
      { label: "تقارير هذا الشهر", value: "0", hint: "أنشئ أول تقرير", icon: FileText },
      { label: "الجاهزية الاستثمارية", value: "—", hint: "قيّم جاهزيتك", icon: TrendingUp },
    ],
    actions: [
      {
        title: "بطاقة المؤسسة",
        desc: "بيانات تُكتب مرة واحدة وتظهر في كل وثيقة.",
        to: "/dashboard/company",
        icon: Building2,
      },
      {
        title: "الفواتير",
        desc: "فاتورة كاملة البيانات، ومعها قيدها المحاسبي.",
        to: "/dashboard/invoices",
        icon: Receipt,
      },
      {
        title: "إدارة المخاطر",
        desc: "سجّل المخاطر وخطط المعالجة.",
        to: "/dashboard/risk",
        icon: ShieldAlert,
      },
      ASSISTANT,
    ],
  },
  professional: {
    tagline: "ملفات زبائنك وتصاريحهم ومواعيدك في مكان واحد.",
    stats: [
      { label: "الزبائن النشطون", value: "0", hint: "أضف زبونك الأول", icon: Users },
      { label: "مهام التدقيق", value: "0", hint: "لا مهام مفتوحة", icon: Briefcase },
      { label: "مواعيد قادمة", value: "0", hint: "خلال 7 أيام", icon: Clock },
      { label: "تحليلات محفوظة", value: "0", hint: "ابدأ تحليلاً جديداً", icon: FileText },
    ],
    actions: [
      {
        title: "ملفات الزبائن",
        desc: "افتح ملف زبون واعمل على تصاريحه من حسابك.",
        to: "/dashboard/clients",
        icon: Users,
      },
      {
        title: "ورشة التدقيق",
        desc: "مهامك، مراحلها وأتعابها.",
        to: "/dashboard/workspace",
        icon: Briefcase,
      },
      {
        title: "الامتثال",
        desc: "نقاط الفحص لكل زبون: SCF والجباية.",
        to: "/dashboard/compliance",
        icon: Scale,
      },
      ASSISTANT,
    ],
  },
  academic: {
    tagline: "من السنة الأولى إلى المناقشة: تمارين، مؤسسة تدريبية، ومسار تخرجك خطوة بخطوة.",
    stats: [
      { label: "خطوات مسار التخرج", value: "—", hint: "اختر مسارك", icon: Milestone },
      { label: "أيام قبل المناقشة", value: "—", hint: "اكتب تاريخ المناقشة", icon: Clock },
      { label: "تمارين صحيحة", value: "0", hint: "جرّب أول تمرين", icon: CheckCircle2 },
      { label: "الدورات المسجّلة", value: "0", hint: "تصفّح الدورات", icon: BookOpen },
    ],
    actions: [
      {
        title: "مسار التخرج",
        desc: "بحث، مؤسسة مصغّرة، مؤسسة ناشئة أو براءة اختراع.",
        to: "/dashboard/graduation",
        icon: Milestone,
      },
      {
        title: "التمارين",
        desc: "فواتير، أجور، ضرائب ومالية، بأرقام جديدة كل مرة.",
        to: "/dashboard/practice",
        icon: Target,
      },
      {
        title: "المؤسسة التدريبية",
        desc: "أمسك محاسبة شهر كامل بالأدوات الحقيقية.",
        to: "/dashboard/training",
        icon: Store,
      },
      ASSISTANT,
    ],
  },
  academicProfessor: {
    tagline: "انشر دروسك، أجب على طلبات التسجيل، وأشرف على مذكرات طلابك.",
    stats: [
      { label: "مذكرات تشرف عليها", value: "0", hint: "يدعوك الطالب ببريدك", icon: BookMarked },
      { label: "طلبات معلّقة", value: "0", hint: "راجع طلبات التسجيل", icon: Clock },
      { label: "دورات منشورة", value: "0", hint: "أنشئ دورتك الأولى", icon: BookOpen },
      { label: "الطلاب", value: "0", hint: "لا طلاب بعد", icon: Users },
    ],
    actions: [
      {
        title: "الإشراف على المذكرات",
        desc: "اقرأ كل جزء واترك ملاحظتك عليه.",
        to: "/dashboard/supervision",
        icon: BookMarked,
      },
      {
        title: "نشر الدروس",
        desc: "أنشئ دورة بعنوان وملخص وتخصص ومستوى.",
        to: "/dashboard/teaching",
        icon: GraduationCap,
      },
      {
        title: "طلبات التسجيل",
        desc: "اقبل أو ارفض طلبات الطلاب.",
        to: "/dashboard/enrollments",
        icon: Users,
      },
      ASSISTANT,
    ],
  },
  investor: {
    tagline: "اكتشف الشركات، قارن بينها بنفس المعايير، وتابع محفظتك.",
    stats: [
      { label: "فرص في قائمتك", value: "0", hint: "ابدأ بالبحث", icon: Search },
      { label: "قيد التقييم", value: "0", hint: "لا تقييمات نشطة", icon: Gauge },
      { label: "صفقات مغلقة", value: "0", hint: "لا صفقات بعد", icon: FolderKanban },
      { label: "متوسط التقييم", value: "—", hint: "قيّم فرصة أولاً", icon: TrendingUp },
    ],
    actions: [
      {
        title: "اكتشاف الشركات",
        desc: "المؤسسات التي نشرت ملفها على المنصة.",
        to: "/dashboard/discovery",
        icon: Search,
      },
      {
        title: "تقييم الفرص",
        desc: "خمسة محاور بنفس السلم لكل فرصة.",
        to: "/dashboard/evaluation",
        icon: Gauge,
      },
      {
        title: "العناية الواجبة",
        desc: "اطلب الوثائق من المؤسسة وتابع ما وصل.",
        to: "/dashboard/diligence",
        icon: Scale,
      },
      {
        title: "المحفظة",
        desc: "ما استثمرته وقيمته ونتائجه.",
        to: "/dashboard/portfolio",
        icon: FolderKanban,
      },
    ],
  },
});

function DashboardHome() {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<Profile | null>(null);
  const statsFn = useTypedServerFn(getDashboardStats);

  useEffect(() => {
    void getAccount().then((a) => setProfile((a?.profile as Profile | undefined) ?? null));
  }, []);

  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: () => statsFn(),
    enabled: !!profile,
  });

  const accountType = profile?.account_type ?? "enterprise";
  const contentKey:
    | AccountType
    | "academicProfessor"
    | "enterpriseMicro"
    | "enterpriseStartup"
    | "enterpriseSme" =
    accountType === "academic" && profile?.account_subtype === "Professor"
      ? "academicProfessor"
      : accountType === "enterprise" && isMicroEnterprise(profile?.account_subtype)
        ? "enterpriseMicro"
        : accountType === "enterprise" && isStartup(profile?.account_subtype)
          ? "enterpriseStartup"
          : accountType === "enterprise" && isSme(profile?.account_subtype)
            ? "enterpriseSme"
            : accountType;
  const c = CONTENT[contentKey];
  const stats = useMemo(() => {
    const live = statsData?.stats ?? [];
    return c.stats.map((s, i) => ({
      ...s,
      value: live[i]?.value ?? (statsLoading ? "…" : s.value),
      hint: live[i]?.hint ?? s.hint,
    }));
  }, [c.stats, statsData, statsLoading]);
  const name = profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "";
  const subtypeLabel = profile?.account_subtype
    ? t(`accounts.subtypes.${profile.account_subtype}`, { defaultValue: profile.account_subtype })
    : null;

  return (
    <div className="p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <section className="gradient-brand rounded-2xl bg-secondary p-6 text-white shadow-lg md:p-10">
          <p className="mb-2 text-xs opacity-90 md:text-sm">
            {t(`accounts.${accountType}.title`)}
            {subtypeLabel ? ` · ${subtypeLabel}` : ""}
          </p>
          <h2 className="text-2xl md:text-3xl font-bold">
            {name
              ? t("dashboard.welcome", { name })
              : profile
                ? tr("مرحباً بك")
                : t("common.loading")}
          </h2>
          <p className="mt-3 max-w-2xl">{c.tagline}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              asChild
              size="sm"
              className="bg-white text-slate-900 hover:bg-white/90 focus-visible:ring-white"
            >
              <Link to="/dashboard/ai-chat">
                <Bot className="h-4 w-4" />
                {tr("ابدأ محادثة مع المساعد")}
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/60 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-white"
            >
              <Link to="/dashboard/documents">
                <FileText className="h-4 w-4" />
                {tr("المستندات")}
              </Link>
            </Button>
          </div>
        </section>

        <section>
          <h3 className="text-lg font-semibold mb-4">{tr("نظرة سريعة")}</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.map((s) => (
              <Card key={s.label}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardDescription className="text-xs">{s.label}</CardDescription>
                    <s.icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{s.value}</div>
                  <p className="text-xs text-muted-foreground mt-1">{tr(s.hint)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {(accountType === "enterprise" || accountType === "professional") && profile && (
          <NextDeadlines clients={accountType === "professional"} />
        )}

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <h3 className="text-lg font-semibold mb-4">{t("dashboard.quickActions")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {c.actions.map((a) => (
                <Link
                  key={a.to}
                  to={a.to}
                  className="group rounded-xl border bg-card p-5 hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start justify-between">
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                      <a.icon className="h-5 w-5" />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-primary rtl:-scale-x-100" />
                  </div>
                  <h4 className="font-medium mt-3">{a.title}</h4>
                  <p className="text-sm text-muted-foreground mt-1">{a.desc}</p>
                </Link>
              ))}
            </div>
          </div>

          <div>
            <FirstSteps steps={statsData?.steps} />
            <p className="mt-4 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
              {tr(
                "المساعد الذكي قد يخطئ. راجع المادة القانونية التي يذكرها قبل أن تعتمد على جوابه في تصريح أو عقد.",
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

/** The steps check themselves: each one is looked up in the member's own data. */
function FirstSteps({ steps }: { steps?: { title: string; to: string; done: boolean }[] }) {
  if (!steps) return <Skeleton className="h-56 rounded-xl" />;
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <section aria-labelledby="first-steps">
      <h3 id="first-steps" className="mb-4 flex justify-between gap-3 text-lg font-semibold">
        {tr("خطواتك الأولى")}
        <span className="font-normal text-muted-foreground tabular-nums">
          {tr("{{v0}} من {{v1}}", { v0: done, v1: steps.length })}
        </span>
      </h3>
      <ol className="rounded-xl border bg-card">
        {steps.map((s) => (
          <li key={s.title} className="border-t first:border-t-0">
            <Link
              to={s.to}
              className="flex min-h-12 items-center gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {s.done ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className={s.done ? "text-muted-foreground" : "font-medium"}>
                {tr(s.title)}
                {s.done && <span className="sr-only"> ({tr("تم")})</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
