import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAdmin } from "@/lib/admin.functions";
import type { Publisher } from "@/lib/audit-file";
import { entriesPage } from "@/lib/books.functions";
import { resolveOwner } from "@/lib/tax.functions";
import { dbFail } from "@/lib/tax/db-error";

const OWNER = { ownerId: z.string().uuid().optional() };
const LOG_PAGE = 30;

const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;

async function readPublisher(): Promise<Publisher | null> {
  const { data, error } = await (await admin())
    .from("platform_settings")
    .select("value")
    .eq("key", "publisher")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value as Publisher | undefined) ?? null;
}

/** Seals, change log and commitment: what an inspector may ask to see. */
export const readAuditFile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object(OWNER).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const owner = await resolveOwner(context, data.ownerId);
    const [seals, log, publisher] = await Promise.all([
      db.rpc("check_seals", { p_owner: owner }),
      db.rpc("check_activity", { p_owner: owner }),
      readPublisher(),
    ]);
    for (const r of [seals, log]) if (r.error) dbFail(r.error.message);
    let commitment: string | null = null;
    if (publisher?.file) {
      const { data: link } = await (await admin()).storage
        .from("platform")
        .createSignedUrl(publisher.file, 3600);
      commitment = link?.signedUrl ?? null;
    }
    return {
      seals: (seals.data ?? []).map((s) => ({
        key: `${s.period_year}-${String(s.period_month).padStart(2, "0")}`,
        seal: s.seal,
        intact: s.intact,
      })),
      log: {
        lines: Number(log.data?.[0]?.lines ?? 0),
        brokenAt: log.data?.[0]?.broken_at ?? null,
      },
      publisher,
      commitment,
    };
  });
export type AuditFile = Awaited<ReturnType<typeof readAuditFile>>;

/** The entries of a year, a thousand at a time: the page puts the file together. */
export const readEntriesPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...OWNER,
        year: z.number().int().min(2000).max(2100),
        from: z.number().int().min(0),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    return entriesPage(
      context.supabase,
      owner,
      `${data.year}-01-01`,
      `${data.year}-12-31`,
      data.from,
      1000,
    );
  });

/** The change log with the values before and after, newest first. */
export const readChanges = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ...OWNER, before: z.string().datetime({ offset: true }).optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const owner = await resolveOwner(context, data.ownerId);
    let q = context.supabase
      .from("activity_log")
      .select("id,actor_id,entity,action,summary,changes,created_at")
      .eq("owner_id", owner)
      .order("created_at", { ascending: false })
      .limit(LOG_PAGE);
    if (data.before) q = q.lt("created_at", data.before);
    const { data: rows, error } = await q;
    if (error) dbFail(error.message);
    const { peopleByIds } = await import("@/lib/people.server");
    const names = await peopleByIds((rows ?? []).map((r) => r.actor_id));
    return {
      more: (rows?.length ?? 0) === LOG_PAGE,
      items: (rows ?? []).map((r) => {
        const { _by, ...changes } = (r.changes ?? {}) as Record<string, unknown>;
        return {
          id: r.id,
          created_at: r.created_at,
          actor: (r.actor_id && names.get(r.actor_id)?.name) || "—",
          isMe: r.actor_id === context.userId,
          action: r.action,
          entity: r.entity,
          summary: r.summary ?? "",
          changes: Object.entries(changes as Record<string, [unknown, unknown]>).map(
            ([field, [was, now]]) => ({ field, was: plain(was), now: plain(now) }),
          ),
        };
      }),
    };
  });

/** A value of the log on one line. */
function plain(v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  if (Array.isArray(v)) {
    return v
      .map((x) => (x && typeof x === "object" ? Object.values(x).join(" ") : String(x)))
      .join(" / ")
      .slice(0, 300);
  }
  return (typeof v === "object" ? JSON.stringify(v) : String(v)).slice(0, 300);
}

// The publisher, written by the administration ----------------------------------------

export const adminReadPublisher = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async () => readPublisher());

export const adminSavePublisher = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().trim().min(3).max(200),
        identity: z.string().trim().max(200),
        address: z.string().trim().max(300),
        contact: z.string().trim().max(200),
        signedOn: z.union([z.string().date(), z.literal("")]),
        file: z.union([z.string().regex(/^[\w-]{10,80}\.pdf$/), z.literal("")]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    if (data.file && !data.signedOn) throw new Error("اكتب تاريخ توقيع التعهد.");
    const { error } = await (await admin())
      .from("platform_settings")
      .upsert({ key: "publisher", value: data, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
