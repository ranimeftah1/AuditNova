import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { memoProgress } from "@/lib/cde.functions";
import { readStudentFile } from "@/lib/student.functions";
import { chaptersOf, toolsOf } from "@/lib/student/paths";
import { workProgress } from "@/lib/student/works";

/**
 * The supervisor of a memo: invited by e-mail by the student (or the
 * micro-enterprise), reads the file from their own account and comments on it.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

const nameOf = (p: {
  first_name: string | null;
  last_name: string | null;
  email?: string | null;
}) => `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || p.email || "—";

async function namesOf(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!wanted.length) return new Map<string, string>();
  const { data } = await (await admin())
    .from("profiles")
    .select("id,first_name,last_name,email")
    .in("id", wanted);
  return new Map((data ?? []).map((p) => [p.id, nameOf(p)]));
}

async function tell(userId: string, title: string, body: string, link: string) {
  try {
    const { notifyUser } = await import("@/lib/notify.server");
    await notifyUser({ userId, title, body, link });
  } catch (e) {
    console.error("[supervision] not notified:", e instanceof Error ? e.message : e);
  }
}

const OPEN = ["pending", "active"];
const MAX_SUPERVISORS = 3;

/** Who may read my memo, and who has not answered yet. */
export const mySupervisors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("memo_supervisors")
      .select("id,supervisor_id,invite_email,status")
      .eq("owner_id", context.userId)
      .in("status", [...OPEN, "declined"])
      .order("created_at");
    if (error) throw new Error(error.message);
    const names = await namesOf((data ?? []).map((r) => r.supervisor_id));
    return (data ?? []).map((r) => ({
      id: r.id,
      name: (r.supervisor_id && names.get(r.supervisor_id)) || r.invite_email,
      email: r.invite_email,
      status: r.status as "pending" | "active" | "declined",
    }));
  });

export const inviteSupervisor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().trim().toLowerCase().max(255).email() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId, claims } = context;
    if (String(claims.email ?? "").toLowerCase() === data.email) {
      throw new Error("اكتب بريد المشرف، لا بريدك أنت");
    }
    const db = await admin();
    const { data: mine, error: mErr } = await db
      .from("memo_supervisors")
      .select("id,invite_email,status")
      .eq("owner_id", userId);
    if (mErr) throw new Error(mErr.message);
    const open = (mine ?? []).filter((r) => OPEN.includes(r.status));
    if (open.some((r) => r.invite_email === data.email)) return { ok: true, member: true };
    if (open.length >= MAX_SUPERVISORS) {
      throw new Error("يمكنك دعوة ثلاثة مشرفين كحد أقصى");
    }
    const { error } = await db.from("memo_supervisors").upsert(
      {
        owner_id: userId,
        invite_email: data.email,
        supervisor_id: null,
        status: "pending",
        created_at: new Date().toISOString(),
        decided_at: null,
      },
      { onConflict: "owner_id,invite_email" },
    );
    if (error) throw new Error(error.message);

    const { data: found } = await db
      .from("profiles")
      .select("id")
      .ilike("email", data.email.replace(/[\\%_]/g, "\\$&"))
      .maybeSingle();
    if (found) {
      const me = (await namesOf([userId])).get(userId) ?? "";
      await tell(found.id, "دعوة للإشراف على مذكرة", me, "/dashboard/supervision");
    }
    return { ok: true, member: Boolean(found) };
  });

/** Ends the access at once, whether the invitation was accepted or not. */
export const removeSupervisor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await (await admin())
      .from("memo_supervisors")
      .update({ status: "ended", decided_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** For the supervisor: the invitations waiting, and the memos already followed. */
export const mySupervision = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data, error } = await supabase
      .from("memo_supervisors")
      .select("id,owner_id,supervisor_id,status,created_at")
      .in("status", OPEN)
      .neq("owner_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    const names = await namesOf(rows.map((r) => r.owner_id));
    const active = rows.filter((r) => r.status === "active" && r.supervisor_id === userId);
    const ids = active.map((r) => r.owner_id);
    const { data: open } = ids.length
      ? await supabase
          .from("memo_comments")
          .select("owner_id,author_id")
          .in("owner_id", ids)
          .is("resolved_at", null)
      : { data: [] };

    const memos = await Promise.all(
      active.map(async (r) => {
        const { journey, works, memo } = await readStudentFile(supabase, r.owner_id);
        // A micro-enterprise has no path of its own: its memo is the six chapters.
        const path = journey.path ?? "micro";
        const chapters = memoProgress(memo);
        const parts = [
          ...chaptersOf(path).map((c) => chapters[c]),
          ...toolsOf(path).map((t) => workProgress(t, works[t])),
        ];
        return {
          ownerId: r.owner_id,
          name: names.get(r.owner_id) ?? "—",
          title: memo.project.title,
          path,
          university: journey.info.university,
          defenseOn: journey.defenseOn,
          done: parts.reduce((s, p) => s + p.done, 0),
          total: parts.reduce((s, p) => s + p.total, 0),
          openComments: (open ?? []).filter((c) => c.owner_id === r.owner_id).length,
        };
      }),
    );
    return {
      invitations: rows
        .filter((r) => r.status === "pending")
        .map((r) => ({ id: r.id, name: names.get(r.owner_id) ?? "—" })),
      memos,
    };
  });

export const answerSupervision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), accept: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { userId, claims } = context;
    const db = await admin();
    const { data: row, error } = await db
      .from("memo_supervisors")
      .select("id,owner_id,invite_email,status")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    const mine = row?.invite_email.toLowerCase() === String(claims.email ?? "").toLowerCase();
    if (!row || !mine || row.status !== "pending") throw new Error("هذه الدعوة لم تعد متاحة");
    const { error: uErr } = await db
      .from("memo_supervisors")
      .update({
        supervisor_id: userId,
        status: data.accept ? "active" : "declined",
        decided_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    if (uErr) throw new Error(uErr.message);
    const me = (await namesOf([userId])).get(userId) ?? "";
    await tell(
      row.owner_id,
      data.accept ? "قبل المشرف دعوتك" : "اعتذر المشرف عن دعوتك",
      me,
      "/dashboard/graduation",
    );
    return { ok: true };
  });

/** The whole file of someone I supervise. The database rules decide; this only says it clearly. */
export const getSupervisedFile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ownerId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed, error } = await context.supabase.rpc("supervises", {
      _owner: data.ownerId,
    });
    if (error) throw new Error(error.message);
    if (!allowed) throw new Error("لا تشرف على هذه المذكرة");
    const [file, names] = await Promise.all([
      readStudentFile(context.supabase, data.ownerId),
      namesOf([data.ownerId]),
    ]);
    return { ...file, name: names.get(data.ownerId) ?? "—" };
  });

const chapterId = z.string().regex(/^[a-z]{2,20}$/);

export const listMemoComments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ownerId: z.string().uuid().optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("memo_comments")
      .select("id,author_id,chapter,body,resolved_at,created_at")
      .eq("owner_id", data.ownerId ?? context.userId)
      .order("created_at");
    if (error) throw new Error(error.message);
    const names = await namesOf((rows ?? []).map((r) => r.author_id));
    return (rows ?? []).map((r) => ({
      ...r,
      author: names.get(r.author_id) ?? "—",
      mine: r.author_id === context.userId,
    }));
  });
export type MemoComment = Awaited<ReturnType<typeof listMemoComments>>[number];

export const addMemoComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ownerId: z.string().uuid().optional(),
        chapter: chapterId,
        body: z.string().trim().min(1).max(3000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const owner = data.ownerId ?? userId;
    const { error } = await supabase
      .from("memo_comments")
      .insert({ owner_id: owner, author_id: userId, chapter: data.chapter, body: data.body });
    if (error) throw new Error("لم تُضف الملاحظة. تأكد من أنك ما زلت مشرفاً على هذا الملف.");
    const me = (await namesOf([userId])).get(userId) ?? "";
    if (owner !== userId) {
      await tell(owner, "ملاحظة جديدة من المشرف", me, "/dashboard/graduation");
    } else {
      const { data: guides } = await supabase
        .from("memo_supervisors")
        .select("supervisor_id")
        .eq("owner_id", userId)
        .eq("status", "active");
      await Promise.all(
        (guides ?? []).map(
          (g) =>
            g.supervisor_id &&
            tell(g.supervisor_id, "رد من صاحب المذكرة", me, `/dashboard/supervision/${userId}`),
        ),
      );
    }
    return { ok: true };
  });

export const setCommentResolved = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), resolved: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("memo_comments")
      .update({ resolved_at: data.resolved ? new Date().toISOString() : null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteMemoComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("memo_comments").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
