import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Logo } from "./Logo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeToggle } from "./ThemeToggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { tr } from "@/lib/tr";

const PAGES = [
  { to: "/", label: "nav.home" },
  { to: "/features", label: "nav.features" },
  { to: "/pricing", label: "nav.pricing" },
  { to: "/about", label: "nav.about" },
  { to: "/contact", label: "nav.contact" },
] as const;

export function SiteHeader() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between gap-2 px-4">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm lg:flex">
          {PAGES.map((p) => (
            <Link
              key={p.to}
              to={p.to}
              className="whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "text-foreground font-semibold" }}
              activeOptions={{ exact: true }}
            >
              {t(p.label)}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
          {user ? (
            <Button asChild size="sm" className="ms-2">
              <Link to="/dashboard">{t("nav.dashboard")}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link to="/auth" search={{ mode: "signin" }}>
                  {t("nav.signin")}
                </Link>
              </Button>
              <Button asChild size="sm" className="ms-1">
                <Link to="/auth" search={{ mode: "signup" }}>
                  {t("nav.signup")}
                </Link>
              </Button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label={tr("القائمة")}>
                <Menu />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              {PAGES.map((p) => (
                <DropdownMenuItem key={p.to} asChild>
                  <Link to={p.to}>{t(p.label)}</Link>
                </DropdownMenuItem>
              ))}
              {!user && (
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link to="/auth" search={{ mode: "signin" }}>
                    {t("nav.signin")}
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
