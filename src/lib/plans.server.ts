import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import {
  DEFAULT_SETTINGS,
  entitlementOf,
  limitsOn,
  PLANS,
  settingsSchema,
  type Entitlement,
  type LimitKind,
  type PlanSettings,
} from "@/lib/plans";

/** Plans on the server: the settings, what an account may do, and the two kinds of limits. */

let cached: { at: number; value: PlanSettings } | null = null;
export const forgetSettings = () => {
  cached = null;
};

export async function readSettings(): Promise<PlanSettings> {
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const { data, error } = await db
    .from("platform_settings")
    .select("value")
    .eq("key", "plans")
    .maybeSingle();
  if (error) {
    // Without the settings nothing is limited: a member never pays for our failure.
    console.error("[plans] settings not read:", error.message);
    return cached?.value ?? DEFAULT_SETTINGS;
  }
  const saved = settingsSchema.safeParse(data?.value);
  const value = saved.success ? saved.data : DEFAULT_SETTINGS;
  cached = { at: Date.now(), value };
  return value;
}

export async function entitlementFor(userId: string): Promise<Entitlement> {
  const [settings, profile, sub] = await Promise.all([
    readSettings(),
    db.from("profiles").select("account_type,account_subtype").eq("id", userId).maybeSingle(),
    db
      .from("subscriptions")
      .select("status,trial_ends_at,current_period_end")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  return entitlementOf(
    { type: profile.data?.account_type ?? null, subtype: profile.data?.account_subtype ?? null },
    sub.data,
    settings,
  );
}

/** The member has used up today's questions. Its message is shown as it is. */
export class AssistantLimit extends Error {}

/**
 * Runs one request to the assistant, counted against the member's day. The free
 * quota is shared by the whole platform: without this, one account could use it up.
 */
export async function counted<T>(userId: string, run: () => Promise<T>): Promise<T> {
  await takeAssistantUse(userId);
  try {
    return await run();
  } catch (e) {
    await giveBackAssistantUse(userId);
    throw e;
  }
}

export async function takeAssistantUse(userId: string) {
  const { plan } = await entitlementFor(userId);
  const { data, error } = await db.rpc("take_assistant_use", {
    _user: userId,
    _limit: PLANS[plan].limits.assistant,
  });
  if (error) {
    console.error("[plans] assistant use not counted:", error.message);
    return;
  }
  if (!data) {
    throw new AssistantLimit(
      "بلغت حد أسئلة المساعد لهذا اليوم. يعود غداً، وكل ما كتبته محفوظ. حدود باقتك في صفحة «اشتراكي».",
    );
  }
}

export async function giveBackAssistantUse(userId: string) {
  const { error } = await db.rpc("return_assistant_use", { _user: userId });
  if (error) console.error("[plans] assistant use not returned:", error.message);
}

const FULL: Record<LimitKind, string> = {
  invoices:
    "بلغت عدد الفواتير في باقتك لهذا الشهر. فواتيرك السابقة مفتوحة وتستطيع تعديلها. لإضافة المزيد، افتح صفحة «اشتراكي».",
  payslips:
    "بلغت عدد كشوف الأجر في باقتك لهذا الشهر. كشوفك السابقة مفتوحة وتستطيع تعديلها. لإضافة المزيد، افتح صفحة «اشتراكي».",
  clients:
    "بلغت عدد ملفات الزبائن في باقتك. ملفاتك الحالية مفتوحة. لإضافة المزيد، افتح صفحة «اشتراكي».",
};

/** First moment of this month, in Algeria (UTC+1 all year). */
export function monthStart(now = new Date()): string {
  const local = new Date(now.getTime() + 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - 3_600_000,
  ).toISOString();
}

/** What an account added this month; the client files it works on count whatever their age. */
export async function usageOf(ownerId: string): Promise<Record<LimitKind, number>> {
  const since = monthStart();
  const head = { count: "exact" as const, head: true };
  const [invoices, payslips, clients] = await Promise.all([
    db.from("tax_invoices").select("id", head).eq("user_id", ownerId).gte("created_at", since),
    db.from("payroll_slips").select("id", head).eq("user_id", ownerId).gte("created_at", since),
    db
      .from("client_access")
      .select("id", head)
      .eq("professional_id", ownerId)
      .eq("status", "active"),
  ]);
  return {
    invoices: invoices.count ?? 0,
    payslips: payslips.count ?? 0,
    clients: clients.count ?? 0,
  };
}

/**
 * Before adding one more. Only ever called for something new: what is already
 * there can always be read, changed and removed. An accountant with a plan works
 * on a client's file without the client's limit.
 */
export async function assertRoom(kind: LimitKind, ownerId: string, actorId: string) {
  if (!limitsOn(await readSettings())) return;
  const limitFor = async (id: string) => PLANS[(await entitlementFor(id)).plan].limits[kind];
  const limits = await Promise.all([...new Set([ownerId, actorId])].map(limitFor));
  if (limits.includes(null)) return;
  const most = Math.max(...(limits as number[]));
  if ((await usageOf(ownerId))[kind] >= most) throw new Error(FULL[kind]);
}
