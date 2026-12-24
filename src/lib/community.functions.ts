import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin.functions";

/**
 * AuditNova community: announcements in the platform's name, and members' posts,
 * replies and polls. Posts are read and written with the member's own client
 * under the database rules; names come from the server and never include emails.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function people(ids: string[]) {
  const { peopleByIds } = await import("@/lib/people.server");
  return peopleByIds(ids);
}

export const POST_KINDS = ["news", "question", "opportunity", "poll"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const ANNOUNCEMENT_TAGS = ["new", "exclusive", "update"] as const;
export type AnnouncementTag = (typeof ANNOUNCEMENT_TAGS)[number];
const AUDIENCES = ["enterprise", "professional", "investor", "academic"] as const;

const PAGE = 15;

export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("community_announcements")
      .select("id,tag,title,body,created_at")
      .order("created_at", { ascending: false })
      .limit(4);
    if (error) throw new Error(error.message);
    return (data ?? []).map((a) => ({ ...a, tag: a.tag as AnnouncementTag }));
  });

export const listPosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        audience: z.enum(AUDIENCES).nullable().default(null),
        before: z.string().datetime({ offset: true }).nullable().default(null),
      })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    let q = supabase
      .from("community_posts")
      .select("id,author_id,author_type,kind,body,poll_options,created_at")
      .order("created_at", { ascending: false })
      .limit(PAGE + 1);
    if (data.audience) q = q.eq("author_type", data.audience);
    if (data.before) q = q.lt("created_at", data.before);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    const page = (rows ?? []).slice(0, PAGE);
    const ids = page.map((p) => p.id);
    if (!ids.length) return { posts: [], next: null };

    const [stats, likes, votes, replies] = await Promise.all([
      supabase.rpc("community_stats", { _posts: ids }),
      supabase.from("community_likes").select("post_id").in("post_id", ids),
      supabase.from("community_votes").select("post_id,option_index").in("post_id", ids),
      supabase
        .from("community_replies")
        .select("id,post_id,author_id,body,created_at")
        .in("post_id", ids)
        .order("created_at")
        .limit(500),
    ]);
    for (const r of [stats, likes, votes, replies]) if (r.error) throw new Error(r.error.message);
    const names = await people([
      ...page.map((p) => p.author_id),
      ...(replies.data ?? []).map((r) => r.author_id),
    ]);
    const who = (id: string) => {
      const p = names.get(id);
      return {
        id,
        name: p?.name ?? "—",
        accountType: p?.accountType ?? "enterprise",
        accountSubtype: p?.accountSubtype ?? null,
        demo: p?.demo ?? false,
      };
    };
    const statOf = new Map((stats.data ?? []).map((s) => [s.post_id, s]));
    const liked = new Set((likes.data ?? []).map((l) => l.post_id));
    const voted = new Map((votes.data ?? []).map((v) => [v.post_id, v.option_index]));
    return {
      posts: page.map((p) => ({
        id: p.id,
        kind: p.kind as PostKind,
        body: p.body,
        created_at: p.created_at,
        author: who(p.author_id),
        mine: p.author_id === userId,
        likes: statOf.get(p.id)?.likes ?? 0,
        liked: liked.has(p.id),
        poll: p.poll_options
          ? {
              options: p.poll_options,
              votes: statOf.get(p.id)?.votes ?? p.poll_options.map(() => 0),
              myVote: voted.get(p.id) ?? null,
            }
          : null,
        replies: (replies.data ?? [])
          .filter((r) => r.post_id === p.id)
          .map((r) => ({
            id: r.id,
            body: r.body,
            created_at: r.created_at,
            author: who(r.author_id),
            mine: r.author_id === userId,
          })),
      })),
      next: (rows ?? []).length > PAGE ? page[page.length - 1].created_at : null,
    };
  });

const limitError = (message: string, what: string) =>
  message.includes("community_daily_limit") ? what : message;

export const createPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(POST_KINDS),
        body: z.string().trim().min(1).max(2000),
        options: z.array(z.string().trim().min(1).max(120)).max(4).default([]),
      })
      .refine((v) => v.kind !== "poll" || v.options.length >= 2, {
        message: "اكتب خيارين على الأقل للاستطلاع",
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("community_posts").insert({
      author_id: context.userId,
      kind: data.kind,
      body: data.body,
      poll_options: data.kind === "poll" ? data.options : null,
    });
    if (error) {
      throw new Error(limitError(error.message, "وصلت إلى الحد اليومي: 20 منشوراً في 24 ساعة"));
    }
    return { ok: true };
  });

export const deletePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("community_posts")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("لا يمكنك حذف هذا المنشور");
    return { ok: true };
  });

export const likePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), on: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = data.on
      ? await supabase.from("community_likes").insert({ post_id: data.id, user_id: userId })
      : await supabase
          .from("community_likes")
          .delete()
          .eq("post_id", data.id)
          .eq("user_id", userId);
    // 23505: already marked (a double tap) — the result is the one wanted.
    if (error && error.code !== "23505") throw new Error(error.message);
    return { ok: true };
  });

export const votePost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), option: z.number().int().min(0).max(3) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("community_votes")
      .upsert(
        { post_id: data.id, user_id: context.userId, option_index: data.option },
        { onConflict: "post_id,user_id" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const replyToPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().uuid(), body: z.string().trim().min(1).max(1000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("community_replies")
      .insert({ post_id: data.id, author_id: userId, body: data.body });
    if (error) {
      throw new Error(limitError(error.message, "وصلت إلى الحد اليومي: 100 رد في 24 ساعة"));
    }
    const { data: post } = await supabase
      .from("community_posts")
      .select("author_id")
      .eq("id", data.id)
      .maybeSingle();
    if (post && post.author_id !== userId) {
      const me = (await people([userId])).get(userId)?.name ?? "";
      const db = await admin();
      await db.from("notifications").insert({
        user_id: post.author_id,
        title: `رد جديد على منشورك من ${me}`,
        body: data.body.slice(0, 140),
        link: "/dashboard/community",
        type: "info",
      });
    }
    return { ok: true };
  });

export const deleteReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("community_replies")
      .delete()
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("لا يمكنك حذف هذا الرد");
    return { ok: true };
  });

/** Tell the administrators about a post; one report per person and post. */
export const reportPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("community_reports")
      .insert({ post_id: data.id, user_id: context.userId });
    if (error?.code === "23505") return { ok: true };
    if (error) throw new Error(error.message);
    const db = await admin();
    const [{ data: admins }, { data: post }] = await Promise.all([
      db.from("user_roles").select("user_id").eq("role", "admin"),
      db.from("community_posts").select("body").eq("id", data.id).maybeSingle(),
    ]);
    if (admins?.length) {
      await db.from("notifications").insert(
        admins.map((a) => ({
          user_id: a.user_id,
          title: "بلاغ عن منشور في مجتمع أوديتنوفا",
          body: (post?.body ?? "").slice(0, 140),
          link: "/dashboard/community",
          type: "warning",
        })),
      );
    }
    return { ok: true };
  });

// ------------------------------------------------- in the platform's name (admin)

export const publishAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d: unknown) =>
    z
      .object({
        tag: z.enum(ANNOUNCEMENT_TAGS),
        title: z.string().trim().min(3).max(160),
        body: z.string().trim().max(2000),
        notify: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { error } = await db.from("community_announcements").insert({
      tag: data.tag,
      title: data.title,
      body: data.body,
      created_by: context.userId,
    });
    if (error) throw new Error(error.message);
    if (!data.notify) return { sent: 0 };
    let sent = 0;
    // Read and written in pages: the data API returns at most 1000 rows at a time.
    for (let from = 0; ; from += 500) {
      const { data: rows, error: readErr } = await db
        .from("profiles")
        .select("id")
        .order("id")
        .range(from, from + 499);
      if (readErr) throw new Error(readErr.message);
      if (!rows?.length) break;
      const { error: sendErr } = await db.from("notifications").insert(
        rows.map((r) => ({
          user_id: r.id,
          title: data.title,
          body: data.body || null,
          link: "/dashboard/community",
          type: "info",
        })),
      );
      if (sendErr) throw new Error(sendErr.message);
      sent += rows.length;
      if (rows.length < 500) break;
    }
    return { sent };
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db.from("community_announcements").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
