import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * Documents vault: each user keeps files in the private `documents` bucket,
 * under a folder named after their user id, and can share a file with
 * another user of the platform (their accountant, an investor) and revoke it.
 *
 * Files are uploaded from the browser (storage rules allow only the user's own
 * folder); a row is then registered here. Downloads always go through
 * `getDocumentLink`, which returns a link valid for five minutes, and only to
 * the owner or to someone the file is shared with.
 */

export const DOCUMENT_CATEGORIES = [
  "legal",
  "tax",
  "social",
  "financial",
  "contract",
  "ip",
  "other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export type DocumentRow = {
  id: string;
  owner_id: string;
  title: string;
  category: DocumentCategory;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  expires_on: string | null;
  notes: string | null;
  created_at: string;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function namesOf(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const db = await admin();
  const { data } = await db.from("profiles").select("id,first_name,last_name").in("id", ids);
  return new Map(
    (data ?? []).map((p) => [p.id, `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "—"]),
  );
}

const DOC_COLS =
  "id,owner_id,title,category,file_name,mime_type,size_bytes,expires_on,notes,created_at";

/** My documents, each with who it is shared with. */
export const listMyDocuments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: docs, error } = await supabase
      .from("documents")
      .select(DOC_COLS)
      .eq("owner_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const { data: shares, error: sErr } = await supabase
      .from("document_shares")
      .select("id,document_id,shared_with,created_at")
      .eq("owner_id", userId);
    if (sErr) throw new Error(sErr.message);
    const names = await namesOf([...new Set((shares ?? []).map((s) => s.shared_with))]);
    return (docs ?? []).map((d) => ({
      ...(d as DocumentRow),
      shares: (shares ?? [])
        .filter((s) => s.document_id === d.id)
        .map((s) => ({ id: s.id, userId: s.shared_with, name: names.get(s.shared_with) ?? "—" })),
    }));
  });

/** Documents other users shared with me. */
export const listSharedWithMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: shares, error } = await supabase
      .from("document_shares")
      .select("document_id,owner_id,created_at")
      .eq("shared_with", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const ids = (shares ?? []).map((s) => s.document_id);
    if (!ids.length) return [];
    const { data: docs, error: dErr } = await supabase
      .from("documents")
      .select(DOC_COLS)
      .in("id", ids);
    if (dErr) throw new Error(dErr.message);
    const names = await namesOf([...new Set((shares ?? []).map((s) => s.owner_id))]);
    const sharedAt = new Map((shares ?? []).map((s) => [s.document_id, s.created_at]));
    return (docs ?? []).map((d) => ({
      ...(d as DocumentRow),
      ownerName: names.get(d.owner_id) ?? "—",
      sharedAt: sharedAt.get(d.id) ?? d.created_at,
    }));
  });

/** Records a file the browser just uploaded to the user's own folder. */
export const registerDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        title: z.string().trim().min(1).max(200),
        category: z.enum(DOCUMENT_CATEGORIES),
        file_path: z.string().min(3).max(500),
        file_name: z.string().min(1).max(255),
        mime_type: z.string().max(120).nullable(),
        size_bytes: z
          .number()
          .int()
          .min(0)
          .max(10 * 1024 * 1024),
        expires_on: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable()
          .optional(),
        notes: z.string().max(1000).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    if (!data.file_path.startsWith(`${context.userId}/`)) {
      throw new Error("مسار الملف غير صالح");
    }
    const { data: row, error } = await context.supabase
      .from("documents")
      .insert({ ...data, owner_id: context.userId, expires_on: data.expires_on ?? null })
      .select(DOC_COLS)
      .single();
    if (error) throw new Error(error.message);
    return row as DocumentRow;
  });

/** A five-minute download link, for the owner or someone it is shared with. */
export const getDocumentLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    // Row-level security returns the row only to its owner or a share recipient.
    const { data: doc, error } = await context.supabase
      .from("documents")
      .select("file_path,file_name")
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!doc) throw new Error("المستند غير موجود أو لم يعد مشاركاً معك");
    const db = await admin();
    const { data: signed, error: sErr } = await db.storage
      .from("documents")
      .createSignedUrl(doc.file_path, 300, { download: doc.file_name });
    if (sErr) throw new Error(sErr.message);
    return { url: signed.signedUrl };
  });

export const shareDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ documentId: z.string().uuid(), userId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    if (data.userId === context.userId) throw new Error("لا يمكن مشاركة المستند مع نفسك");
    const { data: doc, error: dErr } = await context.supabase
      .from("documents")
      .select("id,title")
      .eq("id", data.documentId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (dErr) throw new Error(dErr.message);
    if (!doc) throw new Error("المستند غير موجود");
    const { error } = await context.supabase
      .from("document_shares")
      .upsert(
        { document_id: data.documentId, owner_id: context.userId, shared_with: data.userId },
        { onConflict: "document_id,shared_with", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
    const owner = (await namesOf([context.userId])).get(context.userId) ?? "مستخدم";
    const { notifyUser } = await import("@/lib/notify.server");
    await notifyUser({
      userId: data.userId,
      title: "مستند جديد مشارك معك",
      body: `${owner} شارك معك «${doc.title}».`,
      link: "/dashboard/documents",
    });
    return { ok: true };
  });

export const unshareDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ shareId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("document_shares")
      .delete()
      .eq("id", data.shareId)
      .eq("owner_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: doc, error } = await context.supabase
      .from("documents")
      .select("file_path")
      .eq("id", data.id)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!doc) throw new Error("المستند غير موجود");
    const { error: rmErr } = await context.supabase.storage
      .from("documents")
      .remove([doc.file_path]);
    if (rmErr) throw new Error(rmErr.message);
    const { error: delErr } = await context.supabase.from("documents").delete().eq("id", data.id);
    if (delErr) throw new Error(delErr.message);
    return { ok: true };
  });

/** People to share with: search by name, with their account type. */
export const searchShareTargets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ q: z.string().trim().min(2).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const term = data.q.replace(/[%_,()]/g, " ");
    const db = await admin();
    const { data: rows, error } = await db
      .from("profiles")
      .select("id,first_name,last_name,account_type,account_subtype")
      .or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%`)
      .neq("id", context.userId)
      .limit(10);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
