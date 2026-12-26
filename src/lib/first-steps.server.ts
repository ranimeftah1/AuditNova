import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { isProfessor } from "@/lib/academic-access";
import { isMicroEnterprise, isStartup } from "@/lib/enterprise-access";

export type FirstStep = { title: string; to: string; done: boolean };

/**
 * What to do first in an account. Each step is looked up in the member's own
 * data, so it is done when the work is done, not when a box is ticked.
 */
export async function firstSteps(
  supabase: SupabaseClient<Database>,
  userId: string,
  account: { type: string; subtype: string | null },
): Promise<FirstStep[]> {
  const mine = (
    table: keyof Database["public"]["Tables"],
    match: Record<string, unknown> = { user_id: userId },
  ) =>
    supabase
      .from(table as "companies")
      .select("*", { count: "exact", head: true })
      .match(match);
  type Query = ReturnType<typeof mine>;

  // The tax regime is what the deadlines and the returns are worked out from.
  const card = (): Query =>
    mine("companies")
      .neq("nif", "")
      .not("tax_regime" as "id", "is", null);
  const invoice = (): Query => mine("tax_invoices");
  const steps = ((): [string, string, Query][] => {
    if (account.type === "professional") {
      return [
        ["أضف أول زبون", "/dashboard/clients", mine("pro_clients")],
        [
          "افتح ملف زبون مسجّل في المنصة",
          "/dashboard/clients",
          mine("client_access", { professional_id: userId, status: "active" }),
        ],
        ["سجّل أول موعد", "/dashboard/appointments", mine("pro_appointments")],
        ["افتح أول مهمة تدقيق", "/dashboard/workspace", mine("pro_engagements")],
      ];
    }
    if (account.type === "investor") {
      return [
        ["أضف أول فرصة إلى قائمتك", "/dashboard/discovery", mine("investment_opportunities")],
        [
          "قيّم فرصة",
          "/dashboard/evaluation",
          mine("investment_opportunities").not("score_overall" as "id", "is", null),
        ],
        [
          "ابدأ العناية الواجبة على فرصة",
          "/dashboard/diligence",
          mine("dd_items", { investor_id: userId }),
        ],
        [
          "سجّل أول استثمار",
          "/dashboard/portfolio",
          mine("portfolio_investments", { investor_id: userId }),
        ],
      ];
    }
    if (account.type === "academic" && isProfessor(account.subtype)) {
      return [
        ["أنشئ أول دورة", "/dashboard/teaching", mine("lms_courses", { instructor_id: userId })],
        [
          "أنشئ اختباراً لطلبتك",
          "/dashboard/teaching",
          mine("lms_quizzes", { created_by: userId }),
        ],
        [
          "أشرف على مذكرة طالب",
          "/dashboard/supervision",
          mine("memo_supervisors", { supervisor_id: userId, status: "active" }),
        ],
      ];
    }
    if (account.type === "academic") {
      return [
        [
          "اختر مسار تخرجك",
          "/dashboard/graduation",
          mine("student_journeys").not("path" as "id", "is", null),
        ],
        ["حل أول تمرين", "/dashboard/practice", mine("practice_scores").gt("correct" as "id", 0)],
        ["سجّل أول فاتورة في المؤسسة التدريبية", "/dashboard/training", invoice()],
        [
          "ادعُ أستاذك المشرف",
          "/dashboard/graduation",
          mine("memo_supervisors", { owner_id: userId }),
        ],
      ];
    }
    if (isStartup(account.subtype)) {
      return [
        ["أكمل بطاقة المؤسسة", "/dashboard/company", card()],
        [
          "قيّم جاهزية مؤسستك",
          "/dashboard/startup/readiness",
          mine("startup_assessments", { user_id: userId, kind: "readiness" }),
        ],
        [
          "املأ نموذج العمل",
          "/dashboard/startup/bmc",
          mine("startup_works", { user_id: userId, module: "bmc" }),
        ],
        ["سجّل أول فترة مالية", "/dashboard/kpi", mine("financial_periods")],
        [
          "انشر ملفك أمام المستثمرين",
          "/dashboard/my-listings",
          mine("company_listings", { user_id: userId, is_published: true }),
        ],
      ];
    }
    if (isMicroEnterprise(account.subtype)) {
      return [
        ["أكمل بطاقة المؤسسة", "/dashboard/company", card()],
        [
          "اكتب دراسة السوق",
          "/dashboard/cde/market",
          mine("cde_works", { user_id: userId, module: "market" }),
        ],
        ["أنجز الخطة المالية", "/dashboard/cde/financial", mine("financial_plans")],
        ["سجّل أول فاتورة", "/dashboard/invoices", invoice()],
      ];
    }
    return [
      ["أكمل بطاقة المؤسسة", "/dashboard/company", card()],
      ["سجّل أول فاتورة", "/dashboard/invoices", invoice()],
      ["أعدّ أول كشف أجر", "/dashboard/payroll", mine("payroll_slips")],
      ["حضّر أول تصريح G50", "/dashboard/g50", mine("g50_declarations")],
      [
        "ادعُ محاسبك إلى ملفك",
        "/dashboard/accountant",
        mine("client_access", { enterprise_id: userId }),
      ],
    ];
  })();

  return Promise.all(
    steps.map(async ([title, to, query]) => {
      const { count, error } = await query;
      if (error) console.error("[first steps]", title, error.message);
      return { title, to, done: (count ?? 0) > 0 };
    }),
  );
}
