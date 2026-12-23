import { redirect } from "@tanstack/react-router";
import { getAccount } from "@/lib/session";

/** True when the signed-in user has the `admin` role (read from their own roles). */
export async function isCurrentUserAdmin(): Promise<boolean> {
  return Boolean((await getAccount())?.isAdmin);
}

/**
 * Route guard for admin pages. This only hides the pages from other users;
 * the real protection is `requireAdmin` on every admin server function.
 */
export async function ensureAdmin() {
  if (!(await isCurrentUserAdmin())) throw redirect({ to: "/dashboard" });
}
