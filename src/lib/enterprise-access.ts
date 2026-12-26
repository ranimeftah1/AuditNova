import { redirect } from "@tanstack/react-router";
import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { supabase } from "@/integrations/supabase/client";
import { isProfessor } from "@/lib/academic-access";
import { getAccount } from "@/lib/session";
import { tr } from "@/lib/tr";

export type EnterpriseProfile = {
  account_type: string;
  account_subtype: string | null;
};

export function isStartup(subtype: string | null | undefined) {
  return subtype?.toLowerCase() === "startup";
}

export function isMicroEnterprise(subtype: string | null | undefined) {
  return subtype === "Micro Enterprise";
}

export function isSme(subtype: string | null | undefined) {
  return subtype === "SME";
}

/** The six chapters of the memo: for a micro-enterprise, and for a student who prepares one. */
export function hasCdeAccess(
  accountType: string | null | undefined,
  subtype: string | null | undefined,
) {
  return (
    (accountType === "enterprise" && isMicroEnterprise(subtype)) ||
    (accountType === "academic" && !isProfessor(subtype))
  );
}

/** The five-year plan: whoever has the memo, and the startup. */
export function hasPlanAccess(
  accountType: string | null | undefined,
  subtype: string | null | undefined,
) {
  return hasCdeAccess(accountType, subtype) || (accountType === "enterprise" && isStartup(subtype));
}

export function isEnterprise(accountType: string | null | undefined) {
  return accountType === "enterprise";
}

export async function getEnterpriseProfile(): Promise<EnterpriseProfile | null> {
  return (await getAccount())?.profile ?? null;
}

export async function ensureStartupAccount() {
  const profile = await getEnterpriseProfile();
  if (!profile || profile.account_type !== "enterprise" || !isStartup(profile.account_subtype)) {
    throw redirect({ to: "/dashboard" });
  }
}

export async function ensureCdeAccount() {
  const profile = await getEnterpriseProfile();
  if (!profile || !hasCdeAccess(profile.account_type, profile.account_subtype)) {
    throw redirect({ to: "/dashboard" });
  }
}

export async function ensureSmeAccount() {
  const profile = await getEnterpriseProfile();
  if (!profile || profile.account_type !== "enterprise" || !isSme(profile.account_subtype)) {
    throw redirect({ to: "/dashboard" });
  }
}

async function loadProfile(supabaseClient: { from: typeof supabase.from }, userId: string) {
  const { data } = await supabaseClient
    .from("profiles")
    .select("account_type,account_subtype")
    .eq("id", userId)
    .maybeSingle();
  return data as EnterpriseProfile | null;
}

export const requireEnterpriseAccount = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const supabaseClient = context.supabase;
    const userId = context.userId;
    if (!supabaseClient || !userId) throw new Error("Unauthorized");
    const profile = await loadProfile(supabaseClient, userId);
    if (profile?.account_type !== "enterprise") {
      throw new Error(tr("هذه الصفحة مخصصة لحسابات المؤسسات فقط"));
    }
    return next({ context: { enterpriseProfile: profile } });
  });

export const requireStartupAccount = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const supabaseClient = context.supabase;
    const userId = context.userId;
    if (!supabaseClient || !userId) throw new Error("Unauthorized");
    const profile = await loadProfile(supabaseClient, userId);
    if (profile?.account_type !== "enterprise" || !isStartup(profile.account_subtype)) {
      throw new Error(tr("هذه الصفحة مخصصة للمؤسسات الناشئة (Startup) فقط"));
    }
    return next({ context: { enterpriseProfile: profile } });
  });

export const requireCdeAccount = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const supabaseClient = context.supabase;
    const userId = context.userId;
    if (!supabaseClient || !userId) throw new Error("Unauthorized");
    const profile = await loadProfile(supabaseClient, userId);
    if (!hasCdeAccess(profile?.account_type, profile?.account_subtype)) {
      throw new Error(tr("المذكرة متاحة للمؤسسة المصغّرة وللطالب"));
    }
    return next({ context: { enterpriseProfile: profile } });
  });

export const requirePlanAccount = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const profile = await loadProfile(context.supabase, context.userId);
    if (!hasPlanAccess(profile?.account_type, profile?.account_subtype)) {
      throw new Error(tr("الخطة المالية متاحة للمؤسسة الناشئة والمؤسسة المصغّرة والطالب"));
    }
    return next({ context: { enterpriseProfile: profile } });
  });

export const requireSmeAccount = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const supabaseClient = context.supabase;
    const userId = context.userId;
    if (!supabaseClient || !userId) throw new Error("Unauthorized");
    const profile = await loadProfile(supabaseClient, userId);
    if (profile?.account_type !== "enterprise" || !isSme(profile.account_subtype)) {
      throw new Error(tr("هذه الصفحة مخصصة لحساب SME فقط"));
    }
    return next({ context: { enterpriseProfile: profile } });
  });
