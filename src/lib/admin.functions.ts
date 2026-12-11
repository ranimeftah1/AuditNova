import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

/**
 * Admin control panel: server functions.
 *
 * Every function here goes through `requireAdmin`, which checks on the server
 * that the signed-in user has the `admin` role. Data is then read and written
 * with the service-role client (it bypasses RLS), loaded inside the handlers so
 * it never reaches the browser bundle.
 */

type AccountType = Database["public"]["Enums"]["account_type"];
type AppRole = Database["public"]["Enums"]["app_role"];
type Plan = Database["public"]["Enums"]["subscription_plan"];
type SubStatus = Database["public"]["Enums"]["subscription_status"];

const ACCOUNT_TYPES = ["enterprise", "professional", "academic", "investor"] as const;
const PLANS = ["free", "monthly", "annual"] as const;
const STATUSES = ["trialing", "active", "past_due", "canceled"] as const;

export const requireAdmin = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data, error } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (error || !data) throw new Error("هذه الصفحة مخصصة للأدمين فقط");
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "لوحة الأدمين تحتاج SUPABASE_SERVICE_ROLE_KEY في إعدادات الخادم (Cloudflare > Variables et secrets).",
      );
    }
    return next({ context: { isAdmin: true as const } });
  });

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function countBy<T>(rows: T[], key: (row: T) => string | null | undefined) {
  const out: Record<string, number> = {};
  for (const row of rows) {
    const k = key(row) ?? "—";
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Whether the signed-in user is an admin (used to show the menu entry). */
export const amIAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    return { isAdmin: Boolean(data) };
  });

export const adminStats = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const db = await admin();
    const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const head = { count: "exact" as const, head: true };

    const [
      profiles,
      subs,
      enrollments,
      courses,
      listings,
      threads,
      messages,
      notifications,
      legalDocs,
      unread,
    ] = await Promise.all([
      db.from("profiles").select("id,account_type,account_subtype,created_at"),
      db.from("subscriptions").select("plan,status"),
      db.from("lms_enrollments").select("status"),
      db.from("lms_courses").select("is_published"),
      db.from("company_listings").select("is_published"),
      db.from("chat_threads").select("id", head),
      db.from("chat_messages").select("id", head),
      db.from("notifications").select("id", head),
      db.from("tax_legal_documents").select("is_published"),
      db.from("notifications").select("id", head).is("read_at", null),
    ]);

    const p = profiles.data ?? [];
    return {
      users: {
        total: p.length,
        newThisWeek: p.filter((r) => r.created_at >= weekAgo).length,
        byType: countBy(p, (r) => r.account_type),
        bySubtype: countBy(p, (r) => r.account_subtype),
      },
      subscriptions: {
        byStatus: countBy(subs.data ?? [], (r) => r.status),
        byPlan: countBy(subs.data ?? [], (r) => r.plan),
      },
      courses: {
        total: courses.data?.length ?? 0,
        published: (courses.data ?? []).filter((c) => c.is_published).length,
      },
      enrollments: countBy(enrollments.data ?? [], (r) => r.status),
      listings: {
        total: listings.data?.length ?? 0,
        published: (listings.data ?? []).filter((l) => l.is_published).length,
      },
      legalDocs: {
        total: legalDocs.data?.length ?? 0,
        published: (legalDocs.data ?? []).filter((d) => d.is_published).length,
      },
      chat: { threads: threads.count ?? 0, messages: messages.count ?? 0 },
      notifications: { total: notifications.count ?? 0, unread: unread.count ?? 0 },
    };
  });

export type AdminUser = {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  wilaya_code: number | null;
  account_type: AccountType;
  account_subtype: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  provider: string | null;
  roles: AppRole[];
  subscription: {
    plan: Plan;
    status: SubStatus;
    trial_ends_at: string | null;
    current_period_end: string | null;
  } | null;
};

export const adminListUsers = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async (): Promise<AdminUser[]> => {
    const db = await admin();
    const [profiles, roles, subs, auth] = await Promise.all([
      db
        .from("profiles")
        .select(
          "id,email,first_name,last_name,phone,wilaya_code,account_type,account_subtype,created_at",
        )
        .order("created_at", { ascending: false }),
      db.from("user_roles").select("user_id,role"),
      db.from("subscriptions").select("user_id,plan,status,trial_ends_at,current_period_end"),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
    if (profiles.error) throw new Error(profiles.error.message);

    const rolesBy = new Map<string, AppRole[]>();
    for (const r of roles.data ?? []) {
      rolesBy.set(r.user_id, [...(rolesBy.get(r.user_id) ?? []), r.role]);
    }
    const subBy = new Map((subs.data ?? []).map((s) => [s.user_id, s]));
    const authBy = new Map((auth.data?.users ?? []).map((u) => [u.id, u]));

    return (profiles.data ?? []).map((p) => {
      const a = authBy.get(p.id);
      const s = subBy.get(p.id);
      return {
        ...p,
        email: p.email ?? a?.email ?? null,
        last_sign_in_at: a?.last_sign_in_at ?? null,
        email_confirmed: Boolean(a?.email_confirmed_at),
        provider: (a?.app_metadata?.provider as string | undefined) ?? null,
        roles: rolesBy.get(p.id) ?? [],
        subscription: s
          ? {
              plan: s.plan,
              status: s.status,
              trial_ends_at: s.trial_ends_at,
              current_period_end: s.current_period_end,
            }
          : null,
      };
    });
  });

export const adminUpdateUser = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) =>
    z
      .object({
        userId: z.string().uuid(),
        account_type: z.enum(ACCOUNT_TYPES).optional(),
        account_subtype: z.string().max(60).nullable().optional(),
        roles: z.object({ admin: z.boolean(), instructor: z.boolean() }).optional(),
        subscription: z
          .object({
            plan: z.enum(PLANS),
            status: z.enum(STATUSES),
            current_period_end: z.string().datetime({ offset: true }).nullable(),
            trial_ends_at: z.string().datetime({ offset: true }).nullable(),
          })
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();

    if (data.account_type || data.account_subtype !== undefined) {
      const patch: Database["public"]["Tables"]["profiles"]["Update"] = {};
      if (data.account_type) patch.account_type = data.account_type;
      if (data.account_subtype !== undefined) patch.account_subtype = data.account_subtype;
      const { error } = await db.from("profiles").update(patch).eq("id", data.userId);
      if (error) throw new Error(error.message);
    }

    if (data.roles) {
      if (data.userId === context.userId && !data.roles.admin) {
        throw new Error("لا يمكنك إزالة دور الأدمين من حسابك أنت (حتى لا تفقد الوصول للوحة).");
      }
      for (const role of ["admin", "instructor"] as const) {
        if (data.roles[role]) {
          const { error } = await db
            .from("user_roles")
            .upsert({ user_id: data.userId, role }, { onConflict: "user_id,role" });
          if (error) throw new Error(error.message);
        } else {
          const { error } = await db
            .from("user_roles")
            .delete()
            .eq("user_id", data.userId)
            .eq("role", role);
          if (error) throw new Error(error.message);
        }
      }
    }

    if (data.subscription) {
      const { error } = await db
        .from("subscriptions")
        .upsert({ user_id: data.userId, ...data.subscription }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
    }

    return { ok: true };
  });

export const adminListCourses = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const db = await admin();
    const [courses, enrollments, profiles] = await Promise.all([
      db
        .from("lms_courses")
        .select("id,slug,title,category,level,language,is_published,instructor_id,created_at")
        .order("created_at", { ascending: false }),
      db.from("lms_enrollments").select("course_id,status"),
      db.from("profiles").select("id,first_name,last_name,email"),
    ]);
    if (courses.error) throw new Error(courses.error.message);
    const people = new Map((profiles.data ?? []).map((p) => [p.id, p]));
    const counts = countBy(enrollments.data ?? [], (e) => e.course_id);
    return (courses.data ?? []).map((c) => {
      const t = c.instructor_id ? people.get(c.instructor_id) : undefined;
      return {
        ...c,
        instructor: t ? `${t.first_name ?? ""} ${t.last_name ?? ""}`.trim() || t.email || "—" : "—",
        enrollments: counts[c.id] ?? 0,
      };
    });
  });

export const adminSetCoursePublished = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid(), published: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db
      .from("lms_courses")
      .update({ is_published: data.published })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListListings = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const db = await admin();
    const { data, error } = await db
      .from("company_listings")
      .select("id,company_name,sector,stage,wilaya_code,is_published,status,created_at,user_id")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminSetListingPublished = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid(), published: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db
      .from("company_listings")
      .update({ is_published: data.published })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminListLegalDocs = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => {
    const db = await admin();
    const { data, error } = await db
      .from("tax_legal_documents")
      .select("id,title,category,year,content,keywords,is_published,created_at")
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminSaveLegalDoc = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid().optional(),
        title: z.string().trim().min(3).max(300),
        category: z.string().trim().min(2).max(80),
        year: z.number().int().min(1962).max(2100).nullable(),
        content: z.string().trim().min(10).max(100000),
        keywords: z.array(z.string().trim().min(1).max(60)).max(30),
        is_published: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { id, ...fields } = data;
    const { error } = id
      ? await db.from("tax_legal_documents").update(fields).eq("id", id)
      : await db.from("tax_legal_documents").insert(fields);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteLegalDoc = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db.from("tax_legal_documents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** A link inside the platform ("/dashboard/...") or an https:// address. */
const safeLink = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v.startsWith("/") || v.startsWith("https://"), "رابط غير صالح")
  .optional();

export const adminBroadcast = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) =>
    z
      .object({
        title: z.string().trim().min(3).max(200),
        body: z.string().trim().max(2000).optional(),
        link: safeLink,
        type: z.enum(["info", "success", "warning", "error"]).default("info"),
        audience: z.union([
          z.literal("all"),
          z.enum(ACCOUNT_TYPES),
          z.object({ userId: z.string().uuid() }),
        ]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    let userIds: string[];
    if (typeof data.audience === "object") {
      userIds = [data.audience.userId];
    } else {
      let q = db.from("profiles").select("id");
      if (data.audience !== "all") q = q.eq("account_type", data.audience);
      const { data: rows, error } = await q;
      if (error) throw new Error(error.message);
      userIds = (rows ?? []).map((r) => r.id);
    }
    if (!userIds.length) return { sent: 0 };

    const rows = userIds.map((user_id) => ({
      user_id,
      title: data.title,
      body: data.body || null,
      link: data.link || null,
      type: data.type,
    }));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from("notifications").insert(rows.slice(i, i + 500));
      if (error) throw new Error(error.message);
    }
    return { sent: userIds.length };
  });

/** Admin's own view: switch account type/subtype to see that type's pages. */
export const adminSwitchMyView = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) =>
    z
      .object({
        account_type: z.enum(ACCOUNT_TYPES),
        account_subtype: z.string().max(60).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db
      .from("profiles")
      .update({ account_type: data.account_type, account_subtype: data.account_subtype })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
