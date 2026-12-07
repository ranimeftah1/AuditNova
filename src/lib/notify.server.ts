import { supabaseAdmin } from "@/integrations/supabase/client.server";

type NotifyInput = {
  userId: string;
  title: string;
  body?: string;
  link?: string;
  type?: "info" | "success" | "warning" | "error";
};

/**
 * Sends an in-app notification to a user. Server-side only.
 *
 * Inserts with the service-role client, so callers must check that the
 * current user is allowed to notify `userId` before calling. The database
 * function `notify_user` is no longer callable by signed-in users: from the
 * browser it let anyone send any user a notification with any title and link.
 * Requires SUPABASE_SERVICE_ROLE_KEY on the server.
 */
export async function notifyUser(input: NotifyInput): Promise<void> {
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: input.userId,
    title: input.title,
    body: input.body ?? null,
    link: input.link ?? null,
    type: input.type ?? "info",
  });
  if (error) {
    console.error("[notifyUser]", error.message);
    throw new Error("تعذّر إرسال الإشعار");
  }
}
