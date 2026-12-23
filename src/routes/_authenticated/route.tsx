import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { languageReady } from "@/lib/i18n";
import { getAccount, getCurrentUser } from "@/lib/session";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const [user] = await Promise.all([getCurrentUser(), languageReady()]);
    if (!user) throw redirect({ to: "/auth", search: { mode: "signin" } });
    // Not awaited: the page can draw while the profile is on its way.
    void getAccount();
    return { user };
  },
  component: () => <Outlet />,
});
