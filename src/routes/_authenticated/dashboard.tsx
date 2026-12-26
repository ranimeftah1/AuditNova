import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getAccount, type Account } from "@/lib/session";
import { tr } from "@/lib/tr";
import { ConsentGate } from "@/components/ConsentGate";
import { ActingClientBanner } from "@/components/ActingClientBanner";
import { TrainingBanner } from "@/components/student/TrainingBanner";
import { setActingClient } from "@/lib/acting-client";
import { setTrainingMode } from "@/lib/training-mode";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [{ title: tr("لوحة التحكم — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: DashboardLayout,
});

function DashboardLayout() {
  const { t } = useTranslation();
  const [account, setAccount] = useState<Account | null>(null);
  const profile = account?.profile ?? null;
  const sub = account?.subscription ?? null;
  const isAdmin = Boolean(account?.isAdmin);

  useEffect(() => {
    void getAccount().then((a) => {
      setAccount(a);
      if (a?.profile && a.profile.account_type !== "professional") setActingClient(null);
      setTrainingMode(a?.profile?.account_type === "academic");
    });
  }, []);

  const accountType = profile?.account_type ?? "enterprise";
  const name = profile ? `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim() : "";

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-muted/30">
        <AppSidebar
          accountType={accountType}
          accountSubtype={profile?.account_subtype}
          isAdmin={isAdmin}
        />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center justify-between border-b bg-background px-4 sticky top-0 z-30">
            <div className="flex items-center gap-2">
              <SidebarTrigger />
              <div className="flex flex-col min-w-0">
                <h1 className="font-semibold text-sm md:text-base truncate">
                  {name ? t("dashboard.welcome", { name }) : t("nav.dashboard")}
                </h1>
                {profile && (
                  <p className="text-[11px] md:text-xs text-muted-foreground truncate">
                    {t(`accounts.${accountType}.title`)}
                    {profile.account_subtype
                      ? ` · ${t(`accounts.subtypes.${profile.account_subtype}`, { defaultValue: profile.account_subtype })}`
                      : ""}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {sub?.status === "trialing" && sub.trial_ends_at && (
                <span className="hidden md:inline text-xs px-3 py-1 rounded-full bg-primary/10 text-primary font-medium">
                  {t("dashboard.trialBadge", {
                    date: new Date(sub.trial_ends_at).toLocaleDateString(),
                  })}
                </span>
              )}
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </header>
          <ActingClientBanner enabled={accountType === "professional"} />
          <TrainingBanner enabled={accountType === "academic"} />
          <main className="flex-1 min-h-0">
            <Outlet />
          </main>
          <ConsentGate />
        </div>
      </div>
    </SidebarProvider>
  );
}
