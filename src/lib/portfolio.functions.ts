import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Investor portfolio: investments made and their periodic follow-up
 * (revenue, EBITDA, cash, headcount, a health colour). Also the assistant's
 * comparison of pipeline opportunities, used by the comparison page.
 */

export type PortfolioUpdate = {
  id: string;
  period_end: string;
  revenue_dzd: number | null;
  ebitda_dzd: number | null;
  cash_dzd: number | null;
  employees: number | null;
  health: "green" | "amber" | "red";
  note: string | null;
};

export type PortfolioInvestment = {
  id: string;
  opportunity_id: string | null;
  company_name: string;
  sector: string | null;
  invested_on: string;
  amount_dzd: number;
  equity_pct: number | null;
  entry_valuation_dzd: number | null;
  current_valuation_dzd: number | null;
  status: "active" | "exited" | "written_off";
  exit_amount_dzd: number | null;
  notes: string | null;
  updates: PortfolioUpdate[];
};

export const listPortfolio = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<PortfolioInvestment[]> => {
    const { supabase, userId } = context;
    const { data: inv, error } = await supabase
      .from("portfolio_investments")
      .select("*")
      .eq("investor_id", userId)
      .order("invested_on", { ascending: false });
    if (error) throw new Error(error.message);
    const { data: ups, error: uErr } = await supabase
      .from("portfolio_updates")
      .select("id,investment_id,period_end,revenue_dzd,ebitda_dzd,cash_dzd,employees,health,note")
      .eq("investor_id", userId)
      .order("period_end", { ascending: true });
    if (uErr) throw new Error(uErr.message);
    return (inv ?? []).map((i) => ({
      id: i.id,
      opportunity_id: i.opportunity_id,
      company_name: i.company_name,
      sector: i.sector,
      invested_on: i.invested_on,
      amount_dzd: Number(i.amount_dzd),
      equity_pct: i.equity_pct == null ? null : Number(i.equity_pct),
      entry_valuation_dzd: i.entry_valuation_dzd == null ? null : Number(i.entry_valuation_dzd),
      current_valuation_dzd:
        i.current_valuation_dzd == null ? null : Number(i.current_valuation_dzd),
      status: i.status as PortfolioInvestment["status"],
      exit_amount_dzd: i.exit_amount_dzd == null ? null : Number(i.exit_amount_dzd),
      notes: i.notes,
      updates: (ups ?? [])
        .filter((u) => u.investment_id === i.id)
        .map((u) => ({
          id: u.id,
          period_end: u.period_end,
          revenue_dzd: u.revenue_dzd == null ? null : Number(u.revenue_dzd),
          ebitda_dzd: u.ebitda_dzd == null ? null : Number(u.ebitda_dzd),
          cash_dzd: u.cash_dzd == null ? null : Number(u.cash_dzd),
          employees: u.employees,
          health: u.health as PortfolioUpdate["health"],
          note: u.note,
        })),
    }));
  });

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().min(0).max(1e15);

export const upsertInvestment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        opportunity_id: z.string().uuid().nullable().optional(),
        company_name: z.string().trim().min(1).max(200),
        sector: z.string().trim().max(120).nullable().optional(),
        invested_on: dateStr,
        amount_dzd: z.number().positive().max(1e15),
        equity_pct: z.number().gt(0).max(100).nullable().optional(),
        entry_valuation_dzd: money.nullable().optional(),
        current_valuation_dzd: money.nullable().optional(),
        status: z.enum(["active", "exited", "written_off"]).default("active"),
        exit_amount_dzd: money.nullable().optional(),
        notes: z.string().max(2000).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const row = { ...data, investor_id: userId };
    const q = data.id
      ? supabase
          .from("portfolio_investments")
          .update(row)
          .eq("id", data.id)
          .eq("investor_id", userId)
      : supabase.from("portfolio_investments").insert(row);
    const { error } = await q;
    if (error) throw new Error(error.message);
    if (data.opportunity_id && !data.id) {
      // The deal is done: close the opportunity in the pipeline.
      await supabase
        .from("investment_opportunities")
        .update({ status: "closed", recommendation: "go" })
        .eq("id", data.opportunity_id)
        .eq("user_id", userId);
    }
    return { ok: true };
  });

export const deleteInvestment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("portfolio_investments")
      .delete()
      .eq("id", data.id)
      .eq("investor_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addPortfolioUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        investment_id: z.string().uuid(),
        period_end: dateStr,
        revenue_dzd: z.number().max(1e15).nullable(),
        ebitda_dzd: z.number().max(1e15).nullable(),
        cash_dzd: z.number().max(1e15).nullable(),
        employees: z.number().int().min(0).max(100000).nullable(),
        health: z.enum(["green", "amber", "red"]),
        note: z.string().max(2000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("portfolio_updates")
      .upsert({ ...data, investor_id: context.userId }, { onConflict: "investment_id,period_end" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deletePortfolioUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("portfolio_updates")
      .delete()
      .eq("id", data.id)
      .eq("investor_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** The assistant compares 2 to 4 pipeline opportunities. */
export const compareOpportunitiesAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).min(2).max(4) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("investment_opportunities")
      .select(
        "company_name,sector,stage,ticket_size_dzd,valuation_dzd,revenue_dzd,ebitda_dzd,score_financial,score_legal,score_market,score_risk,score_team,score_overall,notes",
      )
      .in("id", data.ids)
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    if (!rows || rows.length < 2) throw new Error("اختر فرصتين على الأقل");
    const table = rows
      .map(
        (r) =>
          `- ${r.company_name} | ${r.sector ?? "—"} | ${r.stage ?? "—"} | مطلوب ${r.ticket_size_dzd ?? "؟"} دج | تقييم ${r.valuation_dzd ?? "؟"} دج | رقم أعمال ${r.revenue_dzd ?? "؟"} دج | EBITDA ${r.ebitda_dzd ?? "؟"} دج | نقاط: مالي ${r.score_financial ?? "؟"}، قانوني ${r.score_legal ?? "؟"}، سوق ${r.score_market ?? "؟"}، مخاطر ${r.score_risk ?? "؟"}، فريق ${r.score_team ?? "؟"}، إجمالي ${r.score_overall ?? "؟"} | ملاحظات: ${r.notes ?? "—"}`,
      )
      .join("\n");
    const { generateText } = await import("ai");
    const { resolveChatModel } = await import("@/lib/ai-model.server");
    const { model } = resolveChatModel();
    const { text } = await generateText({
      model,
      prompt: `أنت مستشار استثمار في السوق الجزائرية. قارن بين الفرص التالية (النقاط من 0 إلى 100، ونقطة المخاطر الأعلى تعني مخاطر أقل):
${table}

اكتب بالعربية، في أقل من 220 كلمة: 1) ترتيب الفرص مع سبب واحد لكل منها. 2) أقوى نقطة وأضعف نقطة لكل فرصة. 3) توصية واضحة بالخطوة التالية (مثلاً بدء العناية الواجبة مع الأولى). اعتمد فقط على الأرقام أعلاه ولا تخترع معلومات.`,
    });
    return { text };
  });
