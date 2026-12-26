import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin.functions";
import {
  CONTACT_NOT_SENT,
  contactKeepSince,
  contactLimit,
  contactSchema,
  type ContactField,
} from "@/lib/contact-rules";

const LIMIT_REACHED = {
  address: "وصلتنا رسائلك السابقة. يمكنك إرسال رسالة أخرى غداً.",
  hour: "وصلتنا رسائل كثيرة في هذه الساعة. ما كتبته باقٍ في الصفحة، فأعد المحاولة لاحقاً.",
} as const;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function eraseOldMessages(db: Awaited<ReturnType<typeof admin>>) {
  const { error } = await db.from("contact_messages").delete().lt("created_at", contactKeepSince());
  if (error) console.error("[contact] old messages not erased:", error.message);
}

/** Tells the admins that a message is waiting. The message itself is already saved. */
async function tellAdmins(db: Awaited<ReturnType<typeof admin>>, name: string) {
  const { notifyUser } = await import("@/lib/notify.server");
  const { data: admins, error } = await db.from("user_roles").select("user_id").eq("role", "admin");
  if (error) throw new Error(error.message);
  await Promise.all(
    (admins ?? []).map((row) =>
      notifyUser({
        userId: row.user_id,
        title: "رسالة جديدة من صفحة «اتصل بنا»",
        body: name,
        link: "/dashboard/admin/messages",
      }),
    ),
  );
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    // Only that a message is waiting: who wrote and what stay in the database.
    const { sendTelegramMessage } = await import("@/lib/telegram.server");
    await sendTelegramMessage("📩 رسالة جديدة من صفحة «اتصل بنا». تجدها في لوحة الأدمين.");
  }
}

/** Public: anyone can write, signed in or not. Answers "sent" only once the message is saved. */
export const sendContactMessage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => contactSchema.parse(input))
  .handler(async ({ data }) => {
    if (data.website) return { ok: true };

    const db = await admin();
    const now = Date.now();
    const count = () => db.from("contact_messages").select("id", { count: "exact", head: true });
    const [byAddress, lastHour] = await Promise.all([
      count()
        .eq("email", data.email)
        .gte("created_at", new Date(now - 24 * 3600_000).toISOString()),
      count().gte("created_at", new Date(now - 3600_000).toISOString()),
    ]);
    if (byAddress.error || lastHour.error) {
      console.error("[contact] limit not read:", (byAddress.error ?? lastHour.error)?.message);
      throw new Error(CONTACT_NOT_SENT);
    }
    const limit = contactLimit({
      byAddressToday: byAddress.count ?? 0,
      lastHour: lastHour.count ?? 0,
    });
    if (limit) throw new Error(LIMIT_REACHED[limit]);

    const { error } = await db.from("contact_messages").insert({
      name: data.name,
      email: data.email,
      message: data.message,
      locale: data.locale,
    });
    if (error) {
      console.error("[contact] message not saved:", error.message);
      throw new Error(CONTACT_NOT_SENT);
    }

    // The message is safe from here on: a failure below must not say "not sent".
    await eraseOldMessages(db);
    try {
      await tellAdmins(db, data.name);
    } catch (e) {
      console.error("[contact] admins not told:", e instanceof Error ? e.message : e);
    }
    return { ok: true };
  });

export type ContactMessage = Record<ContactField, string> & {
  id: string;
  locale: string;
  created_at: string;
  handled_at: string | null;
};

export const adminListContactMessages = createServerFn({ method: "GET" })
  .middleware([requireAdmin])
  .handler(async (): Promise<ContactMessage[]> => {
    const db = await admin();
    await eraseOldMessages(db);
    const { data, error } = await db
      .from("contact_messages")
      .select("id,name,email,message,locale,created_at,handled_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const adminSetContactHandled = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid(), handled: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db
      .from("contact_messages")
      .update({ handled_at: data.handled ? new Date().toISOString() : null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adminDeleteContactMessage = createServerFn({ method: "POST" })
  .middleware([requireAdmin])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db.from("contact_messages").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
