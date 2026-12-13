import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Logo } from "./Logo";

export function SiteFooter() {
  const { t } = useTranslation();
  const links = [
    { to: "/features", label: t("nav.features") },
    { to: "/pricing", label: t("nav.pricing") },
    { to: "/about", label: t("nav.about") },
    { to: "/contact", label: t("nav.contact") },
    { to: "/privacy", label: t("home.footer.privacy") },
    { to: "/terms", label: t("home.footer.terms") },
  ] as const;
  return (
    <footer className="mt-16 border-t border-border/60">
      <div className="container mx-auto grid gap-8 px-4 py-10 md:grid-cols-[1.4fr_1fr]">
        <div className="max-w-sm">
          <Logo size={32} />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {t("home.footer.about")}
          </p>
        </div>
        <nav aria-label={t("home.footer.nav")} className="md:justify-self-end">
          <ul className="grid grid-cols-2 gap-x-10 gap-y-2.5 text-sm">
            {links.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border/60">
        <div className="container mx-auto flex flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{t("footer.rights", { year: new Date().getFullYear() })}</p>
          <p>{t("footer.made")}</p>
        </div>
      </div>
    </footer>
  );
}
