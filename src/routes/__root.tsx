import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DirectionProvider } from "@radix-ui/react-direction";
import { currentLang, tr } from "@/lib/tr";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import "../lib/i18n";
import { useTranslation } from "react-i18next";
import { I18nBoot } from "../components/I18nBoot";
import { clearAccountCache, loadSupabase } from "../lib/session";
import { Toaster } from "../components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{tr("الصفحة غير موجودة")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {tr("الصفحة التي تبحث عنها غير موجودة.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr("العودة إلى الرئيسية")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{tr("حدث خطأ ما")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{tr("يرجى المحاولة مرة أخرى.")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {tr("أعد المحاولة")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground"
          >
            {tr("العودة إلى الرئيسية")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#0B1E47" },
      { title: "AuditNova — Trust Meets Innovation" },
      {
        name: "description",
        content:
          "Invoices, payslips, tax returns and accounting for Algerian companies and their accountants, with tools for students and investors.",
      },
      { name: "author", content: "AuditNova" },
      { property: "og:title", content: "AuditNova — Trust Meets Innovation" },
      {
        property: "og:description",
        content: "One platform for the company and its accountant, the student and the investor.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "AuditNova" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/icon-48.png" },
      { rel: "apple-touch-icon", href: "/icon-180.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "AuditNova",
          slogan: "Trust Meets Innovation",
          description:
            "Invoicing, tax returns, accounting and learning platform for Algerian companies, accountants, students and investors.",
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    // The server always renders Arabic, so the page is right-to-left from the start.
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // Re-render every page when the language changes, so texts passed through
  // tr() (src/lib/tr.ts) switch language too.
  const { i18n } = useTranslation();
  const router = useRouter();

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    // undefined: not known yet. The library also reports SIGNED_IN each time the
    // tab is opened again, so only a different user reloads the page's data.
    let userId: string | null | undefined;
    void loadSupabase().then((supabase) => {
      if (cancelled) return;
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        const next = session?.user.id ?? null;
        const changed = userId !== undefined && next !== userId;
        userId = next;
        if (!changed && event !== "USER_UPDATED" && event !== "SIGNED_OUT") return;
        clearAccountCache();
        router.invalidate();
        if (next) queryClient.invalidateQueries();
        else queryClient.clear();
      });
      stop = () => data.subscription.unsubscribe();
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nBoot />
      {/* Tabs, lists and menus are left-to-right unless told otherwise, even in an Arabic page. */}
      <DirectionProvider dir={currentLang() === "ar" ? "rtl" : "ltr"}>
        <Outlet key={i18n.resolvedLanguage ?? "ar"} />
      </DirectionProvider>
      <Toaster />
    </QueryClientProvider>
  );
}
