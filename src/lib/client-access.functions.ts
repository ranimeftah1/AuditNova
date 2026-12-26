import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveOwner } from "@/lib/tax.functions";
import { syncG50Entry } from "@/lib/journal-sync";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

/**
 * Accountant delegation.
 *
 * A company invites its accountant by email. The accountant accepts from their
 * client list and can then open the company's file: G50, invoices, payroll and
 * SCF, read and written under the company's own records (the database rules
 * check `has_client_access`). The accountant prepares a G50 and asks for
 * approval; only the company approves. Every change lands in `activity_log`.
 *
 * Accepting an invitation and notifying the other side need the server's
 * privileged client: nobody can attach themselves to a company from the browser.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function notify(userId: string, title: string, body: string, link: string) {
  const db = await admin();
  await db.from("notifications").insert({ user_id: userId, title, body, link, type: "info" });
}

/** Display name of a user: the company name when there is one, else the person's name. */
async function displayNames(ids: string[]) {
  const out = new Map<string, { name: string; email: string | null }>();
  if (!ids.length) return out;
  const db = await admin();
  const [{ data: profiles }, { data: companies }] = await Promise.all([
    db.from("profiles").select("id,first_name,last_name,email").in("id", ids),
    db.from("companies").select("user_id,legal_name,trade_name").in("user_id", ids),
  ]);
  for (const p of profiles ?? []) {
    const person = `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();
    out.set(p.id, { name: person || p.email || "—", email: p.email });
  }
  for (const c of companies ?? []) {
    const company = c.trade_name || c.legal_name;
    const prev = out.get(c.user_id);
    if (company) out.set(c.user_id, { name: company, email: prev?.email ?? null });
  }
  return out;
}

export type AccessRow = {
  id: string;
  status: "pending" | "active" | "declined" | "revoked";
  invite_email: string;
  created_at: string;
  accepted_at: string | null;
  enterprise_id: string;
  professional_id: string | null;
  name: string;
};

// ------------------------------------------------------------------ company side

/** The accountants this company has invited, with their status. */
export const listMyAccountants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("client_access")
      .select("*")
      .eq("enterprise_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const names = await displayNames(
      (data ?? []).map((r) => r.professional_id).filter((x): x is string => Boolean(x)),
    );
    return (data ?? []).map(
      (r): AccessRow => ({
        ...(r as Omit<AccessRow, "name">),
        name: (r.professional_id && names.get(r.professional_id)?.name) || r.invite_email,
      }),
    );
  });

/** Invite an accountant by email (or re-invite after a refusal or a revocation). */
export const inviteAccountant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().trim().toLowerCase().email().max(255) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: me } = await supabase.auth.getUser();
    if (me.user?.email?.toLowerCase() === data.email) {
      throw new Error("لا يمكنك دعوة نفسك");
    }
    const { error } = await supabase.from("client_access").upsert(
      {
        enterprise_id: userId,
        invite_email: data.email,
        status: "pending",
        professional_id: null,
        accepted_at: null,
        revoked_at: null,
      },
      { onConflict: "enterprise_id,invite_email" },
    );
    if (error) throw new Error(error.message);

    // Tell the accountant inside the platform when they already have an account.
    const db = await admin();
    const { data: target } = await db
      .from("profiles")
      .select("id")
      .ilike("email", data.email.replace(/[\\%_]/g, "\\$&"))
      .maybeSingle();
    if (target?.id) {
      const company = (await displayNames([userId])).get(userId)?.name ?? "";
      await notify(
        target.id,
        "دعوة لمتابعة ملف مؤسسة",
        `${company} تدعوك لمتابعة ملفها الجبائي والمحاسبي على AuditNova.`,
        "/dashboard/clients",
      );
    }
    return { ok: true, hasAccount: Boolean(target?.id) };
  });

/** Withdraw an accountant's access. */
export const revokeAccountant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("client_access")
      .update({ status: "revoked", revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("enterprise_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** G50 declarations an accountant has sent to this company for approval. */
export const listPendingApprovals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("g50_declarations")
      .select(
        "id,period_year,period_month,total_due,deadline_date,prepared_by,approval_status,updated_at,computed_data",
      )
      .eq("user_id", userId)
      .eq("approval_status", "requested")
      .order("period_year", { ascending: false })
      .order("period_month", { ascending: false });
    if (error) throw new Error(error.message);
    const names = await displayNames(
      (data ?? []).map((r) => r.prepared_by).filter((x): x is string => Boolean(x)),
    );
    return (data ?? []).map((r) => ({
      ...r,
      prepared_by_name: (r.prepared_by && names.get(r.prepared_by)?.name) || "—",
    }));
  });

/** Approve (validates the declaration) or send it back with a note. */
export async function decideApprovalFor(
  context: Ctx,
  data: { id: string; approve: boolean; note?: string },
) {
  const { supabase, userId } = context;
  const now = new Date().toISOString();
  const { data: row, error } = await supabase
    .from("g50_declarations")
    .update(
      data.approve
        ? {
            status: "validated",
            approval_status: "approved",
            approved_by: userId,
            approved_at: now,
            approval_note: data.note ?? null,
          }
        : {
            status: "draft",
            approval_status: "rejected",
            approved_by: null,
            approved_at: null,
            approval_note: data.note ?? null,
          },
    )
    .eq("id", data.id)
    .eq("user_id", userId)
    .select("id,period_year,period_month,prepared_by,status,computed_data")
    .single();
  if (error) throw new Error(error.message);
  // Approval validates the declaration: its TVA settlement entry goes into the books.
  await syncG50Entry(supabase, userId, row);
  if (row.prepared_by && row.prepared_by !== userId) {
    const period = `${row.period_year}-${String(row.period_month).padStart(2, "0")}`;
    await notify(
      row.prepared_by,
      data.approve ? `تمت الموافقة على G50 ${period}` : `أُعيد تصريح G50 ${period} للتعديل`,
      data.note ?? "",
      "/dashboard/clients",
    );
  }
  return { ok: true };
}

export const decideG50Approval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        approve: z.boolean(),
        note: z.string().trim().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => decideApprovalFor(context, data));

// ------------------------------------------------------------- accountant side

/** Invitations received and companies this accountant works for. */
export const listMyClientFiles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase } = context;
    // Rules return the rows granted to me and the invitations sent to my email.
    const { data, error } = await supabase
      .from("client_access")
      .select("*")
      .in("status", ["pending", "active"])
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const names = await displayNames([...new Set((data ?? []).map((r) => r.enterprise_id))]);
    return (data ?? [])
      .filter((r) => r.enterprise_id !== context.userId)
      .map(
        (r): AccessRow => ({
          ...(r as Omit<AccessRow, "name">),
          name: names.get(r.enterprise_id)?.name ?? "—",
        }),
      );
  });

/** Accept or decline an invitation sent to my email. */
export const respondToInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), accept: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: me } = await supabase.auth.getUser();
    const email = me.user?.email?.toLowerCase();
    if (!email) throw new Error("تعذّر التحقق من الحساب");
    const db = await admin();
    const { data: row, error } = await db
      .from("client_access")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row || row.invite_email.toLowerCase() !== email || row.status !== "pending") {
      throw new Error("هذه الدعوة غير متاحة");
    }
    if (data.accept) {
      const { assertRoom } = await import("@/lib/plans.server");
      await assertRoom("clients", userId, userId);
    }
    const { error: upErr } = await db
      .from("client_access")
      .update(
        data.accept
          ? { status: "active", professional_id: userId, accepted_at: new Date().toISOString() }
          : { status: "declined", professional_id: userId },
      )
      .eq("id", data.id);
    if (upErr) throw new Error(upErr.message);
    const me2 = (await displayNames([userId])).get(userId)?.name ?? email;
    await notify(
      row.enterprise_id,
      data.accept ? "قبل محاسبك الدعوة" : "رُفضت دعوة المحاسب",
      data.accept ? `${me2} صار يتابع ملفك الجبائي والمحاسبي.` : `${me2} رفض متابعة ملفك.`,
      "/dashboard/accountant",
    );
    return { ok: true };
  });

/** Send a prepared G50 to the company for approval. */
export async function requestApprovalFor(
  context: Ctx,
  data: { ownerId: string; year: number; month: number },
) {
  const { supabase } = context;
  await resolveOwner(context, data.ownerId);
  const { data: row, error } = await supabase
    .from("g50_declarations")
    .update({ approval_status: "requested" })
    .eq("user_id", data.ownerId)
    .eq("period_year", data.year)
    .eq("period_month", data.month)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("احفظ التصريح أولاً ثم أرسله للموافقة");
  const period = `${data.year}-${String(data.month).padStart(2, "0")}`;
  await notify(
    data.ownerId,
    `تصريح G50 ${period} بانتظار موافقتك`,
    "حضّر محاسبك التصريح. راجعه ووافق عليه أو أعده للتعديل.",
    "/dashboard/accountant",
  );
  return { ok: true };
}

export const requestG50Approval = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ownerId: z.string().uuid(),
        year: z.number().int(),
        month: z.number().int().min(1).max(12),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => requestApprovalFor(context, data));

// ---------------------------------------------------------------- both sides

/** Who changed what in a company's file (the company, or its accountant). */
export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ownerId: z.string().uuid().optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const owner = data.ownerId ?? userId;
    const { data: rows, error } = await supabase
      .from("activity_log")
      .select("id,actor_id,entity,action,summary,created_at")
      .eq("owner_id", owner)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const names = await displayNames(
      [...new Set((rows ?? []).map((r) => r.actor_id))].filter((x): x is string => Boolean(x)),
    );
    return (rows ?? []).map((r) => ({
      id: r.id,
      created_at: r.created_at,
      actor: (r.actor_id && names.get(r.actor_id)?.name) || "—",
      isMe: r.actor_id === userId,
      action: r.action,
      entity: r.entity,
      summary: r.summary ?? "",
    }));
  });
