import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/** True when the signed-in user has the `admin` role (read from their own roles). */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return false;
  const { data } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.user.id)
    .eq("role", "admin")
    .maybeSingle();
  return Boolean(data);
}

/**
 * Route guard for admin pages. This only hides the pages from other users;
 * the real protection is `requireAdmin` on every admin server function.
 */
export async function ensureAdmin() {
  if (!(await isCurrentUserAdmin())) throw redirect({ to: "/dashboard" });
}
