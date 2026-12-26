/**
 * The signed-in user and their account, read once and shared by every page.
 *
 * The user comes from the session kept in the browser, without a request each
 * time. This only decides what to show: every server function and database
 * query checks the access token again.
 */
import type { User } from "@supabase/supabase-js";

/** Loaded on demand, so public pages do not wait for it. */
export const loadSupabase = () => import("@/integrations/supabase/client").then((m) => m.supabase);

export type AccountType = "enterprise" | "professional" | "academic" | "investor";

export type Account = {
  userId: string;
  profile: {
    first_name: string | null;
    last_name: string | null;
    account_type: AccountType;
    account_subtype: string | null;
  } | null;
  subscription: {
    plan: string;
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
  } | null;
  isAdmin: boolean;
};

let checkedWithServer = false;

export async function getCurrentUser(): Promise<User | null> {
  const supabase = await loadSupabase();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user ?? null;
  if (user && !checkedWithServer) {
    // Once per visit, confirm in the background that the account still exists.
    checkedWithServer = true;
    void supabase.auth.getUser().then(async ({ error }) => {
      if (error?.status !== 401 && error?.status !== 403) return;
      await supabase.auth.signOut({ scope: "local" });
      window.location.assign("/auth?mode=signin");
    });
  }
  return user;
}

const MAX_AGE_MS = 5 * 60_000;
let cached: { userId: string; at: number; value: Promise<Account> } | null = null;

export function clearAccountCache() {
  cached = null;
}

async function fetchAccount(userId: string): Promise<Account> {
  const supabase = await loadSupabase();
  const [profile, subscription, role] = await Promise.all([
    supabase
      .from("profiles")
      .select("first_name,last_name,account_type,account_subtype")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("subscriptions")
      .select("plan,status,trial_ends_at,current_period_end")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle(),
  ]);
  // A failed read must not be remembered as "no profile" or "not an admin".
  if (profile.error || role.error || subscription.error) clearAccountCache();
  return {
    userId,
    profile: profile.data as Account["profile"],
    subscription: subscription.data as Account["subscription"],
    isAdmin: Boolean(role.data),
  };
}

/** Profile, plan and admin role of the signed-in user; null when signed out. */
export async function getAccount(): Promise<Account | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (cached && cached.userId === user.id && Date.now() - cached.at < MAX_AGE_MS) {
    return cached.value;
  }
  const value = fetchAccount(user.id);
  cached = { userId: user.id, at: Date.now(), value };
  value.catch(clearAccountCache);
  return value;
}
