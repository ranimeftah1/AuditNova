import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { INVOICE_NATURES } from "@/lib/tax/constants";
import {
  calcG50,
  signOf,
  type G50Input,
  type G50Result,
  type InvoiceTotals,
} from "@/lib/tax/calculations";
import { monthEnd, periodKey } from "@/lib/tax/journal";
import { readG50Month, resolveOwner, saveG50For, saveInvoiceFor } from "@/lib/tax.functions";
import { decideApprovalFor, requestApprovalFor } from "@/lib/client-access.functions";
import {
  buildMinutes,
  canInvite,
  liveG50Input,
  sameG50,
  type Minutes,
  type RoomEvent,
  type RoomKind,
} from "@/lib/rooms-rules";

/**
 * Work rooms: a company and its accountant (or any members) meet around the live
 * G50 of one month, talk, write decisions, and leave with minutes.
 *
 * Reading, chatting and writing decisions go through the member's own client, so
 * the database rules decide. Creating a room, inviting, writing event lines and
 * closing use the privileged client, always after the checks of `rooms-rules`.
 */

type Db = SupabaseClient<Database>;
type Ctx = { supabase: Db; userId: string };
type RoomRow = Database["public"]["Tables"]["rooms"]["Row"];

const roomId = { roomId: z.string().uuid() };
const ONLINE_MS = 60_000;

async function admin(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

async function people(ids: (string | null | undefined)[]) {
  const { peopleByIds } = await import("@/lib/people.server");
  return peopleByIds(ids);
}

async function notify(userIds: string[], title: string, body: string, link: string) {
  if (!userIds.length) return;
  const db = await admin();
  const { error } = await db
    .from("notifications")
    .insert(userIds.map((user_id) => ({ user_id, title, body, link, type: "info" })));
  if (error) console.error("[rooms notify]", error.message);
}

/** The room as this member may see it; anyone else gets the same answer as for a wrong link. */
async function readRoom(ctx: Ctx, id: string): Promise<RoomRow> {
  const { data, error } = await ctx.supabase.from("rooms").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("هذه الغرفة غير موجودة أو لست مدعواً إليها");
  return data;
}

function mustBeOpen(room: RoomRow) {
  if (room.status !== "open") throw new Error("انتهت هذه الغرفة");
}

/** The company, or its accountant with an active access, may work on the file. */
async function mayEditFile(ctx: Ctx, owner: string): Promise<boolean> {
  if (owner === ctx.userId) return true;
  const { data } = await ctx.supabase
    .from("client_access")
    .select("id")
    .eq("enterprise_id", owner)
    .eq("professional_id", ctx.userId)
    .eq("status", "active")
    .maybeSingle();
  return Boolean(data);
}

async function addEvent(room: string, author: string, event: RoomEvent) {
  const db = await admin();
  const { error } = await db
    .from("room_messages")
    .insert({ room_id: room, author_id: author, kind: "event", body: JSON.stringify(event) });
  if (error) console.error("[rooms event]", error.message);
}

function readEvent(body: string): RoomEvent | null {
  try {
    return JSON.parse(body) as RoomEvent;
  } catch {
    return null;
  }
}

/** The month's G50 as it stands now, and how it compares with the saved declaration. */
async function liveG50(db: Db, owner: string, year: number, month: number) {
  const m = await readG50Month(db, owner, year, month);
  const input = liveG50Input({
    year,
    month: m.period.last,
    saved: (m.declaration?.input_data as unknown as G50Input | null) ?? null,
    sources: m.sources,
    credit: m.tvaCreditCarried,
    quarterly: m.tax.quarterly,
    advance: m.tax.advance ?? undefined,
  });
  const result = calcG50(input);
  const saved = (m.declaration?.computed_data as unknown as G50Result | null) ?? null;
  return { ...m, input, result, upToDate: sameG50(saved, result) };
}

// ----------------------------------------------------------------- my rooms

export type RoomCard = {
  id: string;
  title: string;
  kind: RoomKind;
  status: "open" | "closed";
  starts_at: string | null;
  created_at: string;
  closed_at: string | null;
  file: { company: string; year: number; month: number } | null;
  myStatus: "invited" | "joined";
  isHost: boolean;
  members: { id: string; name: string; host: boolean; here: boolean; pending: boolean }[];
};

export const listRooms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data: rooms, error }, { data: tasks, error: tasksErr }] = await Promise.all([
      supabase
        .from("rooms")
        .select(
          "id,title,kind,status,starts_at,created_at,closed_at,created_by,file_owner_id,period_year,period_month",
        )
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("room_decisions")
        .select("id,room_id,body,due_date,rooms!inner(title,status)")
        .eq("assignee_id", userId)
        .is("done_at", null)
        .eq("rooms.status", "closed")
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(50),
    ]);
    if (error) throw new Error(error.message);
    if (tasksErr) throw new Error(tasksErr.message);
    const ids = (rooms ?? []).map((r) => r.id);
    const { data: members, error: mErr } = ids.length
      ? await supabase
          .from("room_members")
          .select("room_id,user_id,role,status,last_seen_at")
          .in("room_id", ids)
          .neq("status", "declined")
      : { data: [], error: null };
    if (mErr) throw new Error(mErr.message);
    const names = await people([
      ...(members ?? []).map((m) => m.user_id),
      ...(rooms ?? []).map((r) => r.file_owner_id),
    ]);
    const now = Date.now();
    const cards = (rooms ?? []).map((r): RoomCard => {
      const inside = (members ?? []).filter((m) => m.room_id === r.id);
      return {
        id: r.id,
        title: r.title,
        kind: r.kind as RoomKind,
        status: r.status as RoomCard["status"],
        starts_at: r.starts_at,
        created_at: r.created_at,
        closed_at: r.closed_at,
        file: r.file_owner_id
          ? {
              company: names.get(r.file_owner_id)?.name ?? "—",
              year: r.period_year!,
              month: r.period_month!,
            }
          : null,
        myStatus:
          inside.find((m) => m.user_id === userId)?.status === "joined" ? "joined" : "invited",
        isHost: r.created_by === userId,
        members: inside.map((m) => ({
          id: m.user_id,
          name: names.get(m.user_id)?.name ?? "—",
          host: m.role === "host",
          here:
            r.status === "open" &&
            Boolean(m.last_seen_at) &&
            now - new Date(m.last_seen_at!).getTime() < ONLINE_MS,
          pending: m.status === "invited",
        })),
      };
    });
    return {
      open: cards.filter((c) => c.status === "open"),
      closed: cards.filter((c) => c.status === "closed").slice(0, 12),
      tasks: (tasks ?? []).map((t) => ({
        id: t.id,
        room_id: t.room_id,
        body: t.body,
        due_date: t.due_date,
        room: (t.rooms as unknown as { title: string }).title,
      })),
    };
  });

/**
 * People worth proposing: my accountants, my client companies, and those I write
 * to. `include` adds one more account (the author of a post, for instance).
 */
export const roomContacts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ include: z.string().uuid().optional() }).parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const [{ data: access }, { data: dms }] = await Promise.all([
      supabase.from("client_access").select("enterprise_id,professional_id").eq("status", "active"),
      supabase
        .from("direct_messages")
        .select("sender_id,recipient_id")
        .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .limit(60),
    ]);
    const accountants = (access ?? [])
      .filter((a) => a.enterprise_id === userId)
      .map((a) => a.professional_id);
    const clients = (access ?? [])
      .filter((a) => a.professional_id === userId)
      .map((a) => a.enterprise_id);
    const peers = (dms ?? []).map((d) => (d.sender_id === userId ? d.recipient_id : d.sender_id));
    const ids = [...new Set([data.include, ...accountants, ...clients, ...peers])]
      .filter((x): x is string => Boolean(x) && x !== userId)
      .slice(0, 12);
    const names = await people(ids);
    return {
      contacts: ids.flatMap((id) => names.get(id) ?? []),
      clients: clients.flatMap((id) => names.get(id) ?? []),
    };
  });

// -------------------------------------------------------------- open a room

export const createRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().trim().min(2).max(120),
        kind: z.enum(["office", "meeting"]),
        file: z
          .object({
            ownerId: z.string().uuid().optional(),
            year: z.number().int().min(2000).max(2100),
            month: z.number().int().min(1).max(12),
          })
          .nullable(),
        invitees: z.array(z.string().uuid()).max(7),
        startsAt: z.string().datetime().nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const owner = data.file ? await resolveOwner(context, data.file.ownerId) : null;
    const room = { created_by: userId, file_owner_id: owner, status: "open" };
    // An accountant's file room always includes the company it belongs to.
    const invitees = [
      ...new Set([...data.invitees, ...(owner && owner !== userId ? [owner] : [])]),
    ].filter((id) => id !== userId);
    if (invitees.some((target) => !canInvite({ me: userId, target, room }))) {
      throw new Error("المؤسسة وحدها تدعو أشخاصاً آخرين إلى ملفها");
    }
    if (!invitees.length) throw new Error("ادعُ شخصاً واحداً على الأقل");
    const opening = data.file
      ? (await liveG50(supabase, owner!, data.file.year, data.file.month)).result.totalDue
      : null;
    const db = await admin();
    const { data: id, error } = await db.rpc("create_room", {
      p_room: {
        created_by: userId,
        title: data.title,
        kind: data.kind,
        file_owner_id: owner,
        period_year: data.file?.year ?? null,
        period_month: data.file?.month ?? null,
        starts_at: data.startsAt,
        opening_total: opening,
      },
      p_invitees: invitees,
    });
    if (error) throw new Error(seatError(error.message));
    await addEvent(id, userId, { code: "room_opened" });
    const me = (await people([userId])).get(userId)?.name ?? "";
    await notify(
      invitees,
      `دعوة إلى غرفة من ${me}`,
      data.startsAt ? `${data.title} — ${data.startsAt.slice(0, 10)}` : data.title,
      `/dashboard/rooms/${id}`,
    );
    return { id };
  });

const seatError = (message: string) =>
  message.includes("room_full") ? "الغرفة ممتلئة: المكتب لـ 3 أشخاص والاجتماع لـ 8" : message;

export const inviteToRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...roomId, userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const room = await readRoom(context, data.roomId);
    mustBeOpen(room);
    if (!canInvite({ me: context.userId, target: data.userId, room })) {
      throw new Error("لا تملك صلاحية الدعوة إلى هذه الغرفة");
    }
    const db = await admin();
    const { data: already } = await db
      .from("room_members")
      .select("status")
      .eq("room_id", room.id)
      .eq("user_id", data.userId)
      .maybeSingle();
    if (already && already.status !== "declined") return { ok: true };
    const { error } = await db.from("room_members").upsert(
      {
        room_id: room.id,
        user_id: data.userId,
        status: "invited",
        invited_by: context.userId,
        invited_at: new Date().toISOString(),
      },
      { onConflict: "room_id,user_id" },
    );
    if (error) throw new Error(seatError(error.message));
    const me = (await people([context.userId])).get(context.userId)?.name ?? "";
    await notify(
      [data.userId],
      `دعوة إلى غرفة من ${me}`,
      room.title,
      `/dashboard/rooms/${room.id}`,
    );
    return { ok: true };
  });

/** The company (on its file) or the host takes someone out of the room. */
export const removeFromRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...roomId, userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const room = await readRoom(context, data.roomId);
    mustBeOpen(room);
    const boss = room.file_owner_id ?? room.created_by;
    if (context.userId !== boss || data.userId === boss) {
      throw new Error("لا تملك صلاحية إخراج هذا العضو");
    }
    const db = await admin();
    const { error } = await db
      .from("room_members")
      .delete()
      .eq("room_id", room.id)
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Accept or decline an invitation. */
export const respondToRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ ...roomId, join: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("room_members")
      .update(
        data.join
          ? { status: "joined", last_seen_at: new Date().toISOString() }
          : { status: "declined" },
      )
      .eq("room_id", data.roomId)
      .eq("user_id", context.userId);
    if (error) throw new Error(seatError(error.message));
    return { ok: true };
  });

// ------------------------------------------------------------- inside a room

/** Everything on screen except the file. Also marks this member as present. */
export const visitRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object(roomId).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const room = await readRoom(context, data.roomId);
    const [members, messages, decisions] = await Promise.all([
      supabase
        .from("room_members")
        .select("user_id,role,status,last_seen_at,invited_by")
        .eq("room_id", room.id)
        .neq("status", "declined"),
      supabase
        .from("room_messages")
        .select("id,author_id,kind,body,created_at")
        .eq("room_id", room.id)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("room_decisions")
        .select("id,body,assignee_id,due_date,created_by,created_at,done_at")
        .eq("room_id", room.id)
        .order("created_at"),
    ]);
    for (const r of [members, messages, decisions]) if (r.error) throw new Error(r.error.message);
    const mine = members.data?.find((m) => m.user_id === userId);
    const now = Date.now();
    if (room.status === "open" && mine?.status === "joined") {
      const seen = mine.last_seen_at ? new Date(mine.last_seen_at).getTime() : 0;
      if (now - seen > 20_000) {
        await supabase
          .from("room_members")
          .update({ last_seen_at: new Date(now).toISOString() })
          .eq("room_id", room.id)
          .eq("user_id", userId);
        mine.last_seen_at = new Date(now).toISOString();
      }
    }
    const names = await people([
      ...(members.data ?? []).map((m) => m.user_id),
      ...(messages.data ?? []).map((m) => m.author_id),
      ...(decisions.data ?? []).map((d) => d.assignee_id),
      room.file_owner_id,
    ]);
    const nameOf = (id: string | null) => (id && names.get(id)?.name) || "—";
    const editor = room.file_owner_id ? await mayEditFile(context, room.file_owner_id) : false;
    const boss = room.file_owner_id ?? room.created_by;
    return {
      room: {
        id: room.id,
        title: room.title,
        kind: room.kind as RoomKind,
        status: room.status as "open" | "closed",
        starts_at: room.starts_at,
        created_at: room.created_at,
        minutes: room.minutes as unknown as Minutes | null,
        file: room.file_owner_id
          ? {
              company: nameOf(room.file_owner_id),
              year: room.period_year!,
              month: room.period_month!,
            }
          : null,
      },
      me: {
        id: userId,
        joined: mine?.status === "joined",
        isFileOwner: room.file_owner_id === userId,
        canEditFile: editor,
        canClose: userId === room.created_by || userId === room.file_owner_id,
        canRemove: userId === boss,
        canInviteAnyone: userId === boss,
      },
      members: (members.data ?? [])
        .map((m) => ({
          id: m.user_id,
          name: nameOf(m.user_id),
          accountType: names.get(m.user_id)?.accountType ?? "enterprise",
          accountSubtype: names.get(m.user_id)?.accountSubtype ?? null,
          host: m.role === "host",
          pending: m.status === "invited",
          here:
            room.status === "open" &&
            Boolean(m.last_seen_at) &&
            now - new Date(m.last_seen_at!).getTime() < ONLINE_MS,
        }))
        .sort((a, b) => Number(b.host) - Number(a.host)),
      messages: (messages.data ?? []).reverse().map((m) => ({
        id: m.id,
        author: nameOf(m.author_id),
        mine: m.author_id === userId,
        at: m.created_at,
        text: m.kind === "text" ? m.body : null,
        event: m.kind === "event" ? readEvent(m.body) : null,
      })),
      decisions: (decisions.data ?? []).map((d) => ({
        id: d.id,
        body: d.body,
        assignee_id: d.assignee_id,
        assignee: d.assignee_id ? nameOf(d.assignee_id) : null,
        due_date: d.due_date,
        done: Boolean(d.done_at),
        canTick: d.assignee_id === userId || d.created_by === userId,
        canRemove: d.created_by === userId && room.status === "open",
      })),
    };
  });

/** The file on the table: live figures for everyone in the room, details for those who work on it. */
export const getRoomFile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object(roomId).parse(d))
  .handler(async ({ data, context }) => {
    const room = await readRoom(context, data.roomId);
    if (!room.file_owner_id) return null;
    const { data: mine } = await context.supabase
      .from("room_members")
      .select("status")
      .eq("room_id", room.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (mine?.status !== "joined") return null;
    const owner = room.file_owner_id;
    const [year, month] = [room.period_year!, room.period_month!];
    const editor = await mayEditFile(context, owner);
    // A guest of the company reads the totals through the server, never the records.
    const db = editor ? context.supabase : await admin();
    const g = await liveG50(db, owner, year, month);
    let invoices: {
      id: string;
      number: string;
      date: string;
      type: "sale" | "purchase";
      party: string;
      ht: number;
      tva: number;
    }[] = [];
    if (editor) {
      const { data: rows, error } = await context.supabase
        .from("tax_invoices")
        .select(
          "id,credit_of,invoice_number,invoice_date,invoice_type,seller_name,buyer_name,totals",
        )
        .eq("user_id", owner)
        .gte("invoice_date", `${periodKey(year, g.period.first)}-01`)
        .lte("invoice_date", monthEnd(year, g.period.last))
        .order("invoice_date", { ascending: false })
        .limit(100);
      if (error) throw new Error(error.message);
      invoices = (rows ?? []).map((r) => {
        const totals = r.totals as unknown as InvoiceTotals | null;
        return {
          id: r.id,
          number: r.invoice_number,
          date: r.invoice_date,
          type: r.invoice_type as "sale" | "purchase",
          party: (r.invoice_type === "purchase" ? r.seller_name : r.buyer_name) ?? "",
          ht: signOf(r) * (totals?.totalHt ?? 0),
          tva: signOf(r) * (totals?.totalTva ?? 0),
        };
      });
    }
    const r = g.result;
    return {
      year,
      month,
      deadline: r.deadline,
      figures: {
        collectee: r.tva.collectee,
        deductible: r.tva.deductible,
        creditCarried: r.tva.creditCarried,
        net: r.tva.net,
        creditToCarry: r.tva.creditToCarry,
        irg: r.payroll.totalIrg,
        ibs: r.ibs.acompte,
        tls: r.tls.amount,
        totalDue: r.totalDue,
      },
      counts: g.counts,
      status: (g.declaration?.status ?? "none") as string,
      approval: (g.declaration?.approval_status ?? "none") as string,
      note: g.declaration?.approval_note ?? null,
      upToDate: g.upToDate,
      openingTotal: room.opening_total === null ? null : Number(room.opening_total),
      invoices,
    };
  });

export const sendRoomMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ ...roomId, body: z.string().trim().min(1).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("room_messages")
      .insert({ room_id: data.roomId, author_id: context.userId, body: data.body });
    if (error) throw new Error("تعذّر الإرسال: الغرفة منتهية أو لم تدخلها بعد");
    return { ok: true };
  });

export const addRoomDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...roomId,
        body: z.string().trim().min(1).max(500),
        assigneeId: z.string().uuid().nullable(),
        dueDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("room_decisions").insert({
      room_id: data.roomId,
      body: data.body,
      assignee_id: data.assigneeId,
      due_date: data.dueDate,
      created_by: context.userId,
    });
    if (error) throw new Error("تعذّر حفظ القرار: الغرفة منتهية أو لم تدخلها بعد");
    return { ok: true };
  });

export const tickRoomDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid(), done: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("room_decisions")
      .update({ done_at: data.done ? new Date().toISOString() : null })
      .eq("id", data.id)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("هذه المهمة ليست لك");
    return { ok: true };
  });

export const removeRoomDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("room_decisions").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---------------------------------------------------------- work on the file

/** The room's file, for someone allowed to change it. */
async function fileForEditing(ctx: Ctx, id: string) {
  const room = await readRoom(ctx, id);
  mustBeOpen(room);
  if (!room.file_owner_id || !(await mayEditFile(ctx, room.file_owner_id))) {
    throw new Error("المؤسسة ومحاسبها فقط يعدّلان الملف");
  }
  return { room, owner: room.file_owner_id, year: room.period_year!, month: room.period_month! };
}

/** Add a missing invoice of the month: the figures change for everyone in the room. */
export const addRoomInvoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...roomId,
        type: z.enum(["sale", "purchase"]),
        nature: z.enum(INVOICE_NATURES),
        number: z.string().trim().min(1).max(50),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        party: z.string().trim().min(1).max(200),
        amountHt: z.number().positive().max(1e12),
        rateKey: z.enum(["standard", "reduced", "exempt"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { room, owner, year, month } = await fileForEditing(context, data.roomId);
    if (data.date < `${periodKey(year, month)}-01` || data.date > monthEnd(year, month)) {
      throw new Error("تاريخ الفاتورة خارج شهر هذا التصريح");
    }
    const partyColumn = data.type === "purchase" ? "seller_name" : "buyer_name";
    const { data: twin, error: twinErr } = await context.supabase
      .from("tax_invoices")
      .select("id")
      .eq("user_id", owner)
      .eq("invoice_type", data.type)
      .eq("invoice_number", data.number)
      .eq(partyColumn, data.party)
      .limit(1);
    if (twinErr) throw new Error(twinErr.message);
    if (twin?.length) throw new Error("هذه الفاتورة مسجّلة من قبل");
    const company = (await people([owner])).get(owner)?.name ?? "—";
    const { totals } = await saveInvoiceFor(context, {
      ownerId: owner,
      invoice_number: data.number,
      invoice_date: data.date,
      invoice_type: data.type,
      nature: data.nature,
      seller_name: data.type === "purchase" ? data.party : company,
      buyer_name: data.type === "purchase" ? company : data.party,
      lines: [
        {
          description: data.type === "purchase" ? "مشتريات" : "مبيعات",
          quantity: 1,
          unitPrice: data.amountHt,
          tvaRateKey: data.rateKey,
        },
      ],
    });
    // Guests read the conversation too: no invoice number or party name in it.
    await addEvent(room.id, context.userId, {
      code: "invoice_added",
      v: { tva: totals.totalTva },
    });
    return { ok: true };
  });

/**
 * send: the accountant saves the live figures and asks the company to approve.
 * validate / return: the company's answer. `seenTotal` is the amount on the
 * person's screen: if the figures moved meanwhile, nothing is sent or approved.
 */
export const decideRoomG50 = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ...roomId,
        action: z.enum(["send", "validate", "return"]),
        seenTotal: z.number(),
        note: z.string().trim().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { room, owner, year, month } = await fileForEditing(context, data.roomId);
    const mine = owner === context.userId;
    if (data.action === "send" ? mine : !mine) {
      throw new Error(
        mine ? "المحاسب هو من يرسل التصريح للموافقة" : "المؤسسة وحدها توافق على تصريحها",
      );
    }
    const g = await liveG50(context.supabase, owner, year, month);
    const total = g.result.totalDue;
    if (Math.abs(total - data.seenTotal) > 0.01) {
      throw new Error("تغيّرت الأرقام منذ لحظات. راجع المبلغ الجديد ثم أعد المحاولة");
    }
    const waiting = g.declaration?.approval_status === "requested";
    if (data.action === "return") {
      if (!waiting) throw new Error("لا يوجد تصريح ينتظر موافقتك");
      await decideApprovalFor(context, {
        id: g.declaration!.id,
        approve: false,
        note: data.note,
      });
      await addEvent(room.id, context.userId, {
        code: "g50_returned",
        v: { note: data.note ?? "" },
      });
      return { ok: true };
    }
    if (data.action === "validate" && waiting && g.upToDate) {
      await decideApprovalFor(context, { id: g.declaration!.id, approve: true, note: data.note });
    } else {
      await saveG50For(context, {
        ...g.input,
        ownerId: owner,
        notes: g.declaration?.notes ?? undefined,
      });
      if (data.action === "send") {
        await requestApprovalFor(context, { ownerId: owner, year, month });
      }
    }
    await addEvent(room.id, context.userId, {
      code: data.action === "send" ? "g50_sent" : "g50_validated",
      v: { total },
    });
    return { ok: true };
  });

// ------------------------------------------------------------------- closing

/** Close the room: writes the minutes, and every decision becomes a task for its owner. */
export const closeRoom = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object(roomId).parse(d))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const room = await readRoom(context, data.roomId);
    mustBeOpen(room);
    if (userId !== room.created_by && userId !== room.file_owner_id) {
      throw new Error("صاحب الغرفة أو المؤسسة فقط ينهيان الجلسة");
    }
    const db = await admin();
    const [members, decisions, events] = await Promise.all([
      db.from("room_members").select("user_id,role,status,last_seen_at").eq("room_id", room.id),
      db
        .from("room_decisions")
        .select("body,assignee_id,due_date")
        .eq("room_id", room.id)
        .order("created_at"),
      db.from("room_messages").select("body").eq("room_id", room.id).eq("kind", "event"),
    ]);
    for (const r of [members, decisions, events]) if (r.error) throw new Error(r.error.message);
    const names = await people([
      ...(members.data ?? []).map((m) => m.user_id),
      ...(decisions.data ?? []).map((d) => d.assignee_id),
      room.file_owner_id,
    ]);
    const live = room.file_owner_id
      ? await liveG50(db, room.file_owner_id, room.period_year!, room.period_month!)
      : null;
    const closedAt = new Date().toISOString();
    const minutes = buildMinutes({
      title: room.title,
      openedAt:
        room.starts_at && room.starts_at < closedAt && room.starts_at > room.created_at
          ? room.starts_at
          : room.created_at,
      closedAt,
      members: (members.data ?? []).map((m) => ({
        id: m.user_id,
        name: names.get(m.user_id)?.name ?? "—",
        role: m.role,
        // The host is there from the start, even before the first heartbeat.
        last_seen_at: m.last_seen_at ?? (m.user_id === userId ? closedAt : null),
      })),
      decisions: decisions.data ?? [],
      events: (events.data ?? []).flatMap((e) => readEvent(e.body) ?? []),
      file: live
        ? {
            company: names.get(room.file_owner_id!)?.name ?? "—",
            year: room.period_year!,
            month: room.period_month!,
            openingTotal: Number(room.opening_total ?? live.result.totalDue),
            closingTotal: live.result.totalDue,
            status: live.upToDate
              ? live.declaration!.approval_status === "requested"
                ? "requested"
                : live.declaration!.status
              : "none",
          }
        : null,
    });
    const { data: closed, error } = await db
      .from("rooms")
      .update({
        status: "closed",
        closed_at: closedAt,
        closed_by: userId,
        minutes: minutes as unknown as Json,
      })
      .eq("id", room.id)
      .eq("status", "open")
      .select("id");
    if (error) throw new Error(error.message);
    if (!closed?.length) throw new Error("انتهت هذه الغرفة");
    await addEvent(room.id, userId, { code: "room_closed" });
    const link = `/dashboard/rooms/${room.id}`;
    const others = (members.data ?? [])
      .filter((m) => m.status === "joined" && m.user_id !== userId)
      .map((m) => m.user_id);
    await notify(others, "محضر الجلسة جاهز", room.title, link);
    const tasks = new Map<string, number>();
    for (const d of decisions.data ?? []) {
      if (d.assignee_id) tasks.set(d.assignee_id, (tasks.get(d.assignee_id) ?? 0) + 1);
    }
    for (const [who, n] of tasks) {
      if (who !== userId) {
        await notify(
          [who],
          `مهام جديدة من جلسة «${room.title}»`,
          `عددها: ${n}`,
          "/dashboard/rooms",
        );
      }
    }
    return { ok: true };
  });
