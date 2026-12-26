import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { memoProgress, readMemo } from "@/lib/cde.functions";
import { isMicroEnterprise, isSme, isStartup } from "@/lib/enterprise-access";
import { maturityOf } from "@/lib/period-math";
import { smeFigures } from "@/lib/sme.functions";
import { startupFigures } from "@/lib/startup.functions";
import { daysLeft, pathProgress, progressOfFile } from "@/lib/student/progress";
import { readStudentFile } from "@/lib/student.functions";

/** The figures come in the order of the labels in `dashboard.index.tsx`, for each account. */
export type DashboardStat = { value: string; hint: string };

export const getDashboardStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("profiles")
      .select("account_type,account_subtype")
      .eq("id", userId)
      .maybeSingle();
    const account = {
      type: profile?.account_type ?? "enterprise",
      subtype: profile?.account_subtype ?? null,
    };
    const { firstSteps } = await import("@/lib/first-steps.server");
    const [{ stats }, steps] = await Promise.all([
      figuresOf(supabase, userId, account),
      firstSteps(supabase, userId, account),
    ]);
    return { stats, steps };
  });

async function figuresOf(
  supabase: SupabaseClient<Database>,
  userId: string,
  { type: accountType, subtype }: { type: string; subtype: string | null },
): Promise<{ stats: DashboardStat[] }> {
  if (accountType === "academic" && subtype === "Professor") {
    const { data: courses } = await supabase
      .from("lms_courses")
      .select("id")
      .eq("instructor_id", userId);
    const courseIds = (courses ?? []).map((c) => c.id);
    const coursesCount = courseIds.length;

    let pendingCount = 0;
    let studentsCount = 0;
    if (courseIds.length) {
      const { data: enrollments } = await supabase
        .from("lms_enrollments")
        .select("user_id,status")
        .in("course_id", courseIds);
      const rows = enrollments ?? [];
      pendingCount = rows.filter((e) => (e as { status?: string }).status === "pending").length;
      studentsCount = new Set(
        rows
          .filter((e) => {
            const st = (e as { status?: string }).status;
            return st === "approved" || !st;
          })
          .map((e) => e.user_id),
      ).size;
    }

    const { data: guided } = await supabase
      .from("memo_supervisors")
      .select("status")
      .in("status", ["pending", "active"])
      .neq("owner_id", userId);
    const invited = (guided ?? []).filter((g) => g.status === "pending").length;

    return {
      stats: [
        {
          value: String((guided ?? []).length - invited),
          hint: invited ? "دعوات تنتظر جوابك" : "يدعوك الطالب ببريدك",
        },
        {
          value: String(pendingCount),
          hint: pendingCount ? "بانتظار مراجعتك" : "لا طلبات معلّقة",
        },
        {
          value: String(coursesCount),
          hint: coursesCount ? "دوراتك المنشورة" : "أنشئ دورتك الأولى",
        },
        { value: String(studentsCount), hint: studentsCount ? "طلاب مقبولون" : "لا طلاب بعد" },
      ] satisfies DashboardStat[],
    };
  }

  if (accountType === "academic") {
    const [file, guides, scores, enrollments] = await Promise.all([
      readStudentFile(supabase, userId),
      supabase
        .from("memo_supervisors")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", userId)
        .eq("status", "active"),
      supabase.from("practice_scores").select("correct").eq("user_id", userId),
      supabase
        .from("lms_enrollments")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "approved"),
    ]);
    const { path, defenseOn } = file.journey;
    const at = pathProgress(progressOfFile(file), (guides.count ?? 0) > 0);
    const left = defenseOn ? daysLeft(defenseOn) : null;
    const correct = (scores.data ?? []).reduce((s, r) => s + r.correct, 0);
    const enrolled = enrollments.count ?? 0;
    return {
      stats: [
        {
          value: path ? `${at.done}/${at.total}` : "—",
          hint: !path ? "اختر مسارك" : at.next ? at.next.title : "أكملت كل الخطوات",
        },
        {
          value: left !== null && left >= 0 ? String(left) : "—",
          hint:
            left === null
              ? "اكتب تاريخ المناقشة"
              : left >= 0
                ? "حتى تاريخ المناقشة"
                : "مضى التاريخ",
        },
        { value: String(correct), hint: correct ? "واصل" : "جرّب أول تمرين" },
        { value: String(enrolled), hint: enrolled ? "دورات مسجّلة" : "تصفّح الدورات" },
      ] satisfies DashboardStat[],
    };
  }

  if (accountType === "professional") {
    const { count: clientsCount } = await supabase
      .from("pro_clients")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "active");

    const { count: tasksCount } = await supabase
      .from("pro_engagements")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "active");

    const now = new Date();
    const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const { count: apptCount } = await supabase
      .from("pro_appointments")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "scheduled")
      .gte("scheduled_at", now.toISOString())
      .lte("scheduled_at", weekLater.toISOString());

    const { count: reportsCount } = await supabase
      .from("pro_analyses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);

    return {
      stats: [
        {
          value: String(clientsCount ?? 0),
          hint: (clientsCount ?? 0) ? "زبائن نشطون" : "أضف زبونك الأول",
        },
        {
          value: String(tasksCount ?? 0),
          hint: (tasksCount ?? 0) ? "مهام مفتوحة" : "لا مهام مفتوحة",
        },
        { value: String(apptCount ?? 0), hint: "خلال 7 أيام" },
        {
          value: String(reportsCount ?? 0),
          hint: (reportsCount ?? 0) ? "تحليلات محفوظة" : "ابدأ تقريراً جديداً",
        },
      ] satisfies DashboardStat[],
    };
  }

  if (accountType === "investor") {
    const { data: rows } = await supabase
      .from("investment_opportunities")
      .select("recommendation,status,score_overall")
      .eq("user_id", userId);
    const all = rows ?? [];
    const total = all.length;
    const evaluating = all.filter(
      (r) =>
        r.recommendation === "pending" || r.status === "screening" || r.status === "due_diligence",
    ).length;
    const portfolio = all.filter((r) => r.status === "closed").length;
    const scored = all.map((r) => Number(r.score_overall)).filter((n) => Number.isFinite(n));
    const avgScore =
      scored.length > 0 ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;

    return {
      stats: [
        { value: String(total), hint: total ? "فرص في المحفظة" : "ابدأ بالبحث" },
        { value: String(evaluating), hint: evaluating ? "قيد التقييم" : "لا تقييمات نشطة" },
        { value: String(portfolio), hint: portfolio ? "صفقات مغلقة" : "محفظتك فارغة" },
        {
          value: avgScore !== null ? String(avgScore) : "—",
          hint: avgScore !== null ? "متوسط الجاهزية" : "—",
        },
      ] satisfies DashboardStat[],
    };
  }

  if (isStartup(subtype)) {
    const f = await startupFigures(supabase, userId);
    const runway = f.growth.runwayMonths;
    return {
      stats: [
        {
          value: f.readinessScore !== null ? `${f.readinessScore}/100` : "—",
          hint: f.readinessScore !== null ? "من آخر تقييم ذاتي" : "أجرِ التقييم الذاتي",
        },
        {
          value: runway !== null ? String(runway) : "—",
          hint:
            runway !== null
              ? "بالأشهر، حسب آخر فترة مالية"
              : f.growth.loss === 0
                ? "الإيراد يغطي المصاريف"
                : "أضف فترة مالية",
        },
        {
          value: String(f.riskAlertCount),
          hint: f.riskAlertCount ? "من بياناتك المالية وسجل المخاطر" : "لا تنبيهات حالياً",
        },
        {
          value: String(f.openCompliance),
          hint: f.openCompliance ? "تنبيهات تنتظر المعالجة" : "لا تنبيهات مفتوحة",
        },
      ] satisfies DashboardStat[],
    };
  }

  if (isSme(subtype)) {
    const f = await smeFigures(supabase, userId);
    return {
      stats: [
        {
          value: String(f.auditCount),
          hint: f.auditCount ? "تقارير محفوظة" : "سجّل أول مهمة تدقيق",
        },
        {
          value: String(f.riskAlertCount),
          hint: f.riskAlertCount ? "من بياناتك المالية وسجل المخاطر" : "لا تنبيهات حالياً",
        },
        {
          value: f.controlScore !== null ? `${f.controlScore}/100` : "—",
          hint: f.controlScore !== null ? "من آخر تقييم للرقابة" : "قيّم الرقابة الداخلية",
        },
        {
          value: String(f.dueObligations),
          hint: f.dueObligations ? "متأخرة أو خلال 10 أيام" : "لا شيء خلال 10 أيام",
        },
      ] satisfies DashboardStat[],
    };
  }

  const [
    { data: periods },
    { data: company },
    { data: risks },
    { data: reports },
    { data: rounds },
  ] = await Promise.all([
    supabase.from("financial_periods").select("*").eq("user_id", userId).order("period_end"),
    supabase
      .from("companies")
      .select("legal_name,nif,nis,rc,ai,address")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("risk_items").select("status").eq("user_id", userId),
    supabase.from("audit_reports").select("created_at").eq("user_id", userId),
    supabase
      .from("investment_rounds")
      .select("target_amount_dzd,raised_amount_dzd,status")
      .eq("user_id", userId),
  ]);

  const { total: score } = maturityOf(periods ?? [], company);

  if (isMicroEnterprise(subtype)) {
    // A chapter counts once something is written in it, not when its row exists.
    const progress = memoProgress(await readMemo(supabase, userId));
    const started = Object.values(progress).filter((p) => p.done > 0).length;
    const reportsCount = reports?.length ?? 0;
    const month = new Date(Date.now() + 3_600_000).toISOString().slice(0, 7);
    const { count: invoices } = await supabase
      .from("tax_invoices")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("invoice_date", `${month}-01`);
    return {
      stats: [
        { value: `${started}/6`, hint: started ? "أجزاء بدأتها" : "ابدأ أول جزء" },
        {
          value: String(invoices ?? 0),
          hint: invoices ? "بتاريخ هذا الشهر" : "سجّل فاتورة",
        },
        {
          value: score !== null ? String(score) : "—",
          hint: score !== null ? "من آخر فترة مالية" : "قيّم مؤسستك",
        },
        {
          value: String(reportsCount),
          hint: reportsCount ? "تقارير محفوظة" : "أنشئ أول تقرير",
        },
      ] satisfies DashboardStat[],
    };
  }

  const openRisks = (risks ?? []).filter((r) => r.status !== "closed").length;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const reportsThisMonth = (reports ?? []).filter(
    (r) => new Date(r.created_at) >= monthStart,
  ).length;

  const activeRounds = (rounds ?? []).filter((r) => r.status !== "closed");
  let readiness = "—";
  if (activeRounds.length) {
    const targets = activeRounds.reduce((s, r) => s + (Number(r.target_amount_dzd) || 0), 0);
    const raised = activeRounds.reduce((s, r) => s + (Number(r.raised_amount_dzd) || 0), 0);
    readiness = targets > 0 ? `${Math.round((raised / targets) * 100)}%` : "—";
  }

  return {
    stats: [
      {
        value: score !== null ? String(score) : "—",
        hint: score !== null ? "من آخر فترة مالية" : "ابدأ التقييم الذاتي",
      },
      { value: String(openRisks), hint: openRisks ? "مخاطر تحت المتابعة" : "لا مخاطر مسجّلة" },
      {
        value: String(reportsThisMonth),
        hint: reportsThisMonth ? "هذا الشهر" : "أنشئ أول تقرير",
      },
      { value: readiness, hint: activeRounds.length ? "جاهزية التمويل" : "قيّم جاهزيتك" },
    ] satisfies DashboardStat[],
  };
}
