import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin.functions";
import { isAccountChoice } from "@/lib/account-types";
import {
  amountFor,
  isPaid,
  limitsOn,
  MONTH_CHOICES,
  periodEnd,
  PLANS,
  salesOpen,
  settingsSchema,
  type Months,
  type PaidPlan,
} from "@/lib/plans";

/** Prices, the member's own plan, subscription requests, and the admin's side of them. */

const server = () => import("@/lib/plans.server");
async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** What the public pages show. Payment details are for members only. */
export const publicPrices = createServerFn({ method: "GET" }).handler(async () => {
  const { prices, yearMonths, limitsFrom } = await (await server()).readSettings();
  return { prices, yearMonths, limitsFrom };
});

const REQUEST =
  "id,plan,months,amount_dzd,status,receipt_path,note,answer,decided_at,created_at" as const;

export const mySubscription = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { readSettings, entitlementFor, usageOf } = await server();
    const today = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);
    const [settings, entitlement, usage, asked, requests] = await Promise.all([
      readSettings(),
      entitlementFor(userId),
      usageOf(userId),
      supabase
        .from("assistant_usage")
        .select("used")
        .eq("user_id", userId)
        .eq("day", today)
        .maybeSingle(),
      supabase
        .from("subscription_requests")
        .select(REQUEST)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(24),
    ]);
    if (requests.error) throw new Error(requests.error.message);
    return {
      settings,
      entitlement,
      // Before the first day, only the assistant is counted: its quota is shared.
      limits: limitsOn(settings)
        ? PLANS[entitlement.plan].limits
        : { ...PLANS[entitlement.plan].limits, invoices: null, payslips: null, clients: null },
      usage: { ...usage, assistant: asked.data?.used ?? 0 },
      requests: requests.data ?? [],
    };
  });
export type MySubscription = Awaited<ReturnType<typeof mySubscription>>;

const months = z
  .number()
  .int()
  .refine((n): n is Months => (MONTH_CHOICES as readonly number[]).includes(n));

async function tellAdmins(title: string, body: string) {
  try {
    const db = await admin();
    const { data } = await db.from("user_roles").select("user_id").eq("role", "admin");
    const { notifyUser } = await import("@/lib/notify.server");
    await Promise.all(
      (data ?? []).map((r) =>
        notifyUser({ userId: r.user_id, title, body, link: "/dashboard/admin/subscriptions" }),
      ),
    );
  } catch (e) {
    console.error("[subscription] admins not notified:", e instanceof Error ? e.message : e);
  }
  try {
    // No name, address or amount leaves the platform: only that something waits.
    const { sendTelegramMessage } = await import("@/lib/telegram.server");
    await sendTelegramMessage(`<b>AuditNova</b>\n${title}. افتح لوحة الأدمين، صفحة الاشتراكات.`);
  } catch (e) {
    console.error("[subscription] no Telegram notice:", e instanceof Error ? e.message : e);
  }
}

export const requestSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ months, note: z.string().trim().max(1000).optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { readSettings, entitlementFor } = await server();
    const [settings, { own }] = await Promise.all([readSettings(), entitlementFor(userId)]);
    if (!isPaid(own)) throw new Error("باقة حسابك مجانية: لا يوجد ما تدفعه");
    if (!salesOpen(settings)) {
      throw new Error("الاشتراكات لم تبدأ بعد: كل شيء مفتوح مجاناً، ولا يوجد ما تدفعه الآن.");
    }
    const { data: row, error } = await (
      await admin()
    )
      .from("subscription_requests")
      .insert({
        user_id: userId,
        plan: own,
        months: data.months,
        // The price is read here, never taken from the page.
        amount_dzd: amountFor(own, data.months, settings),
        note: data.note || null,
      })
      .select("id")
      .single();
    if (error?.code === "23505") throw new Error("عندك طلب ينتظر الجواب. ألغه أولاً لترسل غيره.");
    if (error) throw new Error(error.message);
    await tellAdmins("طلب اشتراك جديد", PLANS[own].name);
    return { id: row.id };
  });

export const cancelRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (await admin())
      .from("subscription_requests")
      .update({ status: "canceled", decided_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("status", "pending");
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** The receipt is uploaded by the browser to the member's own folder, then named here. */
export const attachReceipt = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        path: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9-]{8,80}\.(jpg|jpeg|png|webp|pdf)$/),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!data.path.startsWith(`${context.userId}/`)) throw new Error("هذا الملف ليس في مجلدك");
    const db = await admin();
    const { data: before } = await db
      .from("subscription_requests")
      .select("receipt_path")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    const { data: row, error } = await db
      .from("subscription_requests")
      .update({ receipt_path: data.path })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("هذا الطلب لم يعد ينتظر وصلاً");
    if (before?.receipt_path && before.receipt_path !== data.path) {
      await db.storage.from("receipts").remove([before.receipt_path]);
    }
    await tellAdmins("وصل دفع جديد", "");
    return { ok: true };
  });

/**
 * The kind of account, chosen once: Google sign-ups arrive without one. Later
 * changes go through the graduation step or the platform's admin.
 */
export const chooseAccountKind = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(["enterprise", "professional", "academic", "investor"]),
        subtype: z.string().max(60),
      })
      .refine((v) => isAccountChoice(v.type, v.subtype))
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: me, error: readError } = await db
      .from("profiles")
      .select("account_subtype")
      .eq("id", context.userId)
      .single();
    if (readError) throw new Error(readError.message);
    if (me.account_subtype) {
      throw new Error("نوع حسابك محدد من قبل. لتغييره راسلنا من صفحة «اتصل بنا».");
    }
    const { error } = await db
      .from("profiles")
      .update({ account_type: data.type, account_subtype: data.subtype })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// The admin's side -------------------------------------------------------------

export const adminSubscriptions = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const db = await admin();
    const { readSettings, forgetSettings } = await server();
    forgetSettings();
    const [settings, requests] = await Promise.all([
      readSettings(),
      db
        .from("subscription_requests")
        .select(`${REQUEST},user_id`)
        .order("created_at", { ascending: false })
        .limit(200),
    ]);
    if (requests.error) throw new Error(requests.error.message);
    const rows = requests.data ?? [];
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const [people, subs] = ids.length
      ? await Promise.all([
          db.from("profiles").select("id,first_name,last_name,email,phone").in("id", ids),
          db.from("subscriptions").select("user_id,status,current_period_end").in("user_id", ids),
        ])
      : [{ data: [] }, { data: [] }];
    const links = await Promise.all(
      rows.map(async (r) => {
        if (!r.receipt_path) return null;
        const { data } = await db.storage.from("receipts").createSignedUrl(r.receipt_path, 3600);
        return data?.signedUrl ?? null;
      }),
    );
    return {
      settings,
      requests: rows.map((r, i) => {
        const p = people.data?.find((x) => x.id === r.user_id);
        const s = subs.data?.find((x) => x.user_id === r.user_id);
        return {
          ...r,
          plan: r.plan as PaidPlan,
          receipt: links[i],
          name: `${p?.first_name ?? ""} ${p?.last_name ?? ""}`.trim() || p?.email || "—",
          email: p?.email ?? null,
          phone: p?.phone ?? null,
          paidUntil: s?.status === "active" ? s.current_period_end : null,
        };
      }),
    };
  });
export type AdminRequest = Awaited<ReturnType<typeof adminSubscriptions>>["requests"][number];

export const adminDecideRequest = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        approve: z.boolean(),
        answer: z.string().trim().max(1000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    // Closing the request first: pressing twice, or two admins at once, adds the time once.
    const { data: row, error } = await db
      .from("subscription_requests")
      .update({
        status: data.approve ? "approved" : "refused",
        answer: data.answer || null,
        decided_by: context.userId,
        decided_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("status", "pending")
      .select("user_id,months,plan")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) throw new Error("هذا الطلب عولج من قبل");

    if (data.approve) {
      const { data: sub } = await db
        .from("subscriptions")
        .select("status,current_period_end")
        .eq("user_id", row.user_id)
        .maybeSingle();
      const end = periodEnd(
        row.months,
        sub?.status === "active" ? sub.current_period_end : null,
        await (await server()).readSettings(),
      ).toISOString();
      const { error: sErr } = await db.from("subscriptions").upsert(
        {
          user_id: row.user_id,
          plan: row.months === 12 ? "annual" : "monthly",
          status: "active",
          current_period_end: end,
        },
        { onConflict: "user_id" },
      );
      if (sErr) {
        await db
          .from("subscription_requests")
          .update({ status: "pending", decided_at: null, decided_by: null })
          .eq("id", data.id);
        throw new Error(sErr.message);
      }
    }
    try {
      const { notifyUser } = await import("@/lib/notify.server");
      await notifyUser({
        userId: row.user_id,
        title: data.approve ? "فُعّل اشتراكك" : "لم يُقبل طلب اشتراكك",
        body: data.answer || PLANS[row.plan as PaidPlan].name,
        link: "/dashboard/subscription",
      });
    } catch (e) {
      console.error("[subscription] member not notified:", e instanceof Error ? e.message : e);
    }
    return { ok: true };
  });

export const adminSavePlanSettings = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d: unknown) => settingsSchema.parse(d))
  .handler(async ({ data }) => {
    const { forgetSettings } = await server();
    const { error } = await (await admin())
      .from("platform_settings")
      .upsert({ key: "plans", value: data, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    forgetSettings();
    return { ok: true };
  });
