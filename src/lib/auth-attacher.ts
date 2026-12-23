import { createMiddleware } from "@tanstack/react-start";
import { loadSupabase } from "@/lib/session";

/**
 * Sends the signed-in user's token with every server function call. Same role as
 * the generated src/integrations/supabase/auth-attacher.ts, but it loads the
 * Supabase library on first use instead of with every public page.
 */
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const supabase = await loadSupabase();
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  },
);
