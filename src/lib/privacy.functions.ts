import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { LEGAL_VERSION } from "@/lib/legal-content";

/**
 * The user's rights over their data (Law 18-07 / 25-11): consent to the
 * current terms, a copy of everything the account owns, and deletion.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Has this account accepted the current terms and privacy policy? */
export const getMyConsent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("profiles")
      .select("terms_version,terms_accepted_at")
      .eq("id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const row = data as { terms_version: string | null; terms_accepted_at: string | null } | null;
    return {
      version: row?.terms_version ?? null,
      acceptedAt: row?.terms_accepted_at ?? null,
      current: LEGAL_VERSION,
      upToDate: row?.terms_version === LEGAL_VERSION,
    };
  });

/** Record acceptance of the current terms and privacy policy. */
export const acceptTerms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("profiles")
      .update({ terms_version: LEGAL_VERSION, terms_accepted_at: new Date().toISOString() })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { version: LEGAL_VERSION };
  });

/** Tables the account owns, and the column that names the owner. */
const OWNED: [table: string, column: string][] = [
  ["companies", "user_id"],
  ["financial_periods", "user_id"],
  ["financial_plans", "user_id"],
  ["tax_invoices", "user_id"],
  ["invoice_payments", "user_id"],
  ["payroll_slips", "user_id"],
  ["g50_declarations", "user_id"],
  ["scf_accounts", "user_id"],
  ["scf_journal_entries", "user_id"],
  ["month_closings", "user_id"],
  ["company_assets", "user_id"],
  ["activity_log", "owner_id"],
  ["ifu_years", "user_id"],
  ["deadline_marks", "user_id"],
  ["audit_reports", "user_id"],
  ["risk_items", "user_id"],
  ["sme_compliance_obligations", "user_id"],
  ["sme_control_assessments", "user_id"],
  ["startup_assessments", "user_id"],
  ["startup_compliance_alerts", "user_id"],
  ["startup_works", "user_id"],
  ["cde_works", "user_id"],
  ["student_journeys", "user_id"],
  ["student_works", "user_id"],
  ["memo_supervisors", "owner_id"],
  ["memo_comments", "author_id"],
  ["practice_scores", "user_id"],
  ["investment_rounds", "user_id"],
  ["investment_opportunities", "user_id"],
  ["company_listings", "user_id"],
  ["pro_clients", "user_id"],
  ["pro_engagements", "user_id"],
  ["pro_analyses", "user_id"],
  ["pro_compliance_checks", "user_id"],
  ["pro_appointments", "user_id"],
  ["documents", "owner_id"],
  ["document_shares", "owner_id"],
  ["dd_items", "investor_id"],
  ["portfolio_investments", "investor_id"],
  ["portfolio_updates", "investor_id"],
  ["lms_courses", "instructor_id"],
  ["lms_enrollments", "user_id"],
  ["lms_lesson_progress", "user_id"],
  ["lms_quiz_attempts", "user_id"],
  ["lms_certificates", "user_id"],
  ["chat_threads", "user_id"],
  ["chat_messages", "user_id"],
  ["direct_messages", "sender_id"],
  ["community_posts", "author_id"],
  ["community_replies", "author_id"],
  ["community_likes", "user_id"],
  ["community_votes", "user_id"],
  ["rooms", "created_by"],
  ["room_members", "user_id"],
  ["room_messages", "author_id"],
  ["room_decisions", "created_by"],
  ["notifications", "user_id"],
  ["subscriptions", "user_id"],
  ["subscription_requests", "user_id"],
  ["assistant_usage", "user_id"],
];

/** Everything this account owns, as one JSON text to download (right of access). */
export const exportMyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle();
    const tables: Record<string, unknown[]> = {};
    for (const [table, column] of OWNED) {
      const { data, error } = await supabase
        .from(table as never)
        .select("*")
        .eq(column, userId)
        .limit(5000);
      if (!error && data && (data as unknown[]).length) tables[table] = data as unknown[];
    }
    const { data: received } = await supabase
      .from("direct_messages")
      .select("*")
      .eq("recipient_id", userId)
      .limit(5000);
    if (received?.length) tables.direct_messages_received = received;
    return JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        platform: "AuditNova",
        terms_version: LEGAL_VERSION,
        profile,
        tables,
      },
      null,
      2,
    );
  });

/** Demo accounts used to show the platform cannot be deleted from inside. */
const isDemoEmail = (email: string) => email.toLowerCase().endsWith("@example.com");

async function removeFolder(bucket: string, folder: string) {
  const db = await admin();
  for (let round = 0; round < 20; round++) {
    const { data: files } = await db.storage.from(bucket).list(folder, { limit: 100 });
    if (!files?.length) return;
    await db.storage.from(bucket).remove(files.map((f) => `${folder}/${f.name}`));
    if (files.length < 100) return;
  }
}

/** Delete the account and everything it owns (right to erasure). */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirmEmail: z.string().trim().min(3) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: me, error: meErr } = await supabase.auth.getUser();
    if (meErr || !me.user?.email) throw new Error("تعذّر التحقق من الحساب");
    const email = me.user.email;
    if (email.toLowerCase() !== data.confirmEmail.toLowerCase()) {
      throw new Error("البريد الإلكتروني المكتوب لا يطابق بريد الحساب");
    }
    if (isDemoEmail(email)) throw new Error("حسابات العرض لا تُحذف من هنا");

    const db = await admin();
    await removeFolder("documents", userId);
    await removeFolder("lms-lessons", userId);
    await removeFolder("receipts", userId);
    // Courses only lose their instructor when the user goes: remove them first.
    const { error: cErr } = await db.from("lms_courses").delete().eq("instructor_id", userId);
    if (cErr) throw new Error(cErr.message);
    const { error } = await db.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  });
