import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  Briefcase,
  Building2,
  Check,
  Coins,
  FileDown,
  GraduationCap,
  Languages,
  LockKeyhole,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import markUrl from "@/assets/auditnova-mark.webp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AuditNova — AI Audit & Compliance for Algerian SMEs" },
      {
        name: "description",
        content:
          "One platform for Algerian companies, their accountants, investors and universities: G50, payroll and IBS calculated under the current finance law, investor readiness and academic support.",
      },
      { property: "og:title", content: "AuditNova — Trust Meets Innovation" },
      {
        property: "og:description",
        content: "AI-powered audit & compliance platform for Algerian SMEs and startups.",
      },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: LandingPage,
});

/** The four parties AuditNova connects, placed around the hub (logical sides follow RTL). */
const HUB_NODES = [
  { k: "enterprise", Icon: Building2, pos: "top-0 left-1/2 -translate-x-1/2" },
  { k: "professional", Icon: Briefcase, pos: "top-1/2 start-0 -translate-y-1/2" },
  { k: "investor", Icon: Coins, pos: "top-1/2 end-0 -translate-y-1/2" },
  { k: "academic", Icon: GraduationCap, pos: "bottom-0 left-1/2 -translate-x-1/2" },
] as const;

const ROLES = [
  { k: "enterprise", Icon: Building2 },
  { k: "professional", Icon: Briefcase },
  { k: "investor", Icon: Coins },
  { k: "academic", Icon: GraduationCap },
] as const;

/** Sample G50 (December 2026) — the platform's own demo data, computed with the current rules. */
const SAMPLE_G50 = { tva: 438_700, irg: 48_018, ibs: 71_500 };

function HubDiagram() {
  const { t } = useTranslation();
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[460px]">
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 h-full w-full text-primary/35"
        aria-hidden
      >
        <circle cx="50" cy="50" r="33" fill="none" stroke="currentColor" strokeWidth="0.3" />
        <g stroke="currentColor" strokeWidth="0.45" strokeDasharray="1.4 1.4" className="hub-flow">
          <line x1="50" y1="12" x2="50" y2="40" />
          <line x1="50" y1="60" x2="50" y2="88" />
          <line x1="12" y1="50" x2="40" y2="50" />
          <line x1="60" y1="50" x2="88" y2="50" />
        </g>
      </svg>

      <div className="absolute left-1/2 top-1/2 flex h-[30%] w-[30%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-primary/20 bg-card shadow-elegant dark:bg-white">
        <img src={markUrl} alt="" className="h-1/2 w-1/2 object-contain" />
        <span className="mt-1 font-display text-xs font-bold text-secondary sm:text-sm">
          AuditNova
        </span>
      </div>

      {HUB_NODES.map(({ k, Icon, pos }, i) => (
        <div
          key={k}
          className={`hub-node absolute ${pos} flex w-[38%] flex-col items-center text-center`}
          style={{ animationDelay: `${300 + i * 350}ms` }}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground dark:bg-primary dark:text-primary-foreground">
            <Icon className="h-5 w-5" />
          </span>
          <span className="mt-1.5 text-[13px] font-semibold leading-tight sm:text-sm">
            {t(`home.hub.${k}.name`)}
          </span>
          <span className="mt-1 rounded-full bg-accent px-2 py-0.5 text-[11px] leading-tight text-accent-foreground sm:text-xs">
            {t(`home.hub.${k}.flow`)}
          </span>
        </div>
      ))}
    </div>
  );
}

function LandingPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? "ar";
  const nf = new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-DZ" : "en-US", {
    maximumFractionDigits: 0,
  });
  const dzd = (n: number) => `${nf.format(n)} ${t("home.product.currency")}`;
  const total = SAMPLE_G50.tva + SAMPLE_G50.irg + SAMPLE_G50.ibs;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* HERO — the platform as a hub between the four parties */}
        <section className="border-b border-border/60">
          <div className="container mx-auto grid items-center gap-12 px-4 py-14 md:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-8">
            <div className="max-w-xl text-start">
              <h1 className="font-display text-[2.1rem] font-extrabold leading-[1.2] tracking-tight text-secondary dark:text-foreground md:text-5xl md:leading-[1.15]">
                {t("home.hero.title")}
              </h1>
              <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
                {t("home.hero.subtitle")}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg">
                  <Link to="/auth" search={{ mode: "signup" }}>
                    {t("home.hero.cta")}
                    <ArrowRight className="ms-1 h-4 w-4 rtl:rotate-180" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link to="/features">{t("home.hero.secondary")}</Link>
                </Button>
              </div>
              <ul className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <li className="inline-flex items-center gap-2">
                  <BadgeCheck className="h-4 w-4 text-success" />
                  {t("home.hero.free")}
                </li>
                <li className="inline-flex items-center gap-2">
                  <Languages className="h-4 w-4 text-primary" />
                  {t("home.hero.languages")}
                </li>
              </ul>
            </div>
            <HubDiagram />
          </div>
        </section>

        {/* ALGERIAN TAX RULES — what is computed, and that it is current */}
        <section className="bg-secondary text-secondary-foreground">
          <div className="container mx-auto flex flex-col gap-6 px-4 py-8 lg:flex-row lg:items-center lg:gap-10">
            <h2 className="shrink-0 font-display text-lg font-bold lg:max-w-[16rem]">
              {t("home.compliance.title")}
            </h2>
            <ul className="grid flex-1 grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {(["g50", "irg", "ibs", "payroll", "scf", "invoices"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary-glow" />
                  <span className="opacity-95">{t(`home.compliance.${k}`)}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* PRODUCT — a real G50 result */}
        <section className="container mx-auto grid items-center gap-12 px-4 py-20 lg:grid-cols-2">
          <div className="max-w-lg">
            <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
              {t("home.product.title")}
            </h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">{t("home.product.desc")}</p>
            <ul className="mt-6 space-y-3">
              {(["rules", "export", "history"] as const).map((k) => (
                <li key={k} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>{t(`home.product.${k}`)}</span>
                </li>
              ))}
            </ul>
          </div>

          <figure className="rounded-2xl border border-border bg-card p-5 shadow-elegant sm:p-7">
            <figcaption className="flex items-center justify-between gap-3 border-b border-border pb-4">
              <span className="font-semibold">{t("home.product.cardTitle")}</span>
              <span className="text-xs text-muted-foreground">{t("home.product.sample")}</span>
            </figcaption>
            <dl className="divide-y divide-border">
              {(
                [
                  ["tva", SAMPLE_G50.tva],
                  ["irg", SAMPLE_G50.irg],
                  ["ibs", SAMPLE_G50.ibs],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-3.5 text-sm">
                  <dt className="text-muted-foreground">{t(`home.product.${k}`)}</dt>
                  <dd className="font-medium tabular-nums">{dzd(v)}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3 rounded-xl bg-accent/60 px-4 py-4">
              <div>
                <p className="text-sm text-muted-foreground">{t("home.product.total")}</p>
                <p className="font-display text-2xl font-extrabold tabular-nums text-primary">
                  {dzd(total)}
                </p>
              </div>
              <p className="text-sm text-muted-foreground">{t("home.product.deadline")}</p>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <FileDown className="h-4 w-4" />
              {t("home.product.pdf")}
            </div>
          </figure>
        </section>

        {/* ROLES — four seats around one file */}
        <section className="border-y border-border/60 bg-muted/40 py-20">
          <div className="container mx-auto px-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
                {t("home.roles.title")}
              </h2>
              <p className="mt-3 leading-relaxed text-muted-foreground">{t("home.roles.desc")}</p>
            </div>
            <div className="mt-10 grid overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-2 lg:grid-cols-4">
              {ROLES.map(({ k, Icon }, i) => (
                <Link
                  key={k}
                  to="/auth"
                  search={{ mode: "signup" }}
                  className={[
                    "group flex flex-col p-6 transition-colors hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none",
                    i > 0 ? "border-t border-border sm:border-t-0" : "",
                    i % 2 === 1 ? "sm:border-s" : "",
                    i >= 2 ? "sm:border-t lg:border-t-0" : "",
                    i > 0 ? "lg:border-s" : "",
                  ].join(" ")}
                >
                  <Icon className="h-6 w-6 text-primary" />
                  <h3 className="mt-4 text-lg font-bold">{t(`home.roles.${k}.title`)}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t(`home.roles.${k}.who`)}</p>
                  <ul className="mt-5 space-y-2.5 text-sm">
                    {[1, 2, 3].map((n) => (
                      <li key={n} className="flex items-start gap-2">
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
                        {t(`home.roles.${k}.f${n}`)}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-6 inline-flex items-center gap-1 text-sm font-medium text-primary">
                    {t(`home.roles.${k}.cta`)}
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* HOW IT WORKS — a real sequence */}
        <section className="container mx-auto px-4 py-20">
          <h2 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
            {t("home.steps.title")}
          </h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <li key={n} className="relative border-t-2 border-primary pt-5">
                <span className="font-display text-sm font-bold text-primary">{nf.format(n)}</span>
                <h3 className="mt-2 text-lg font-bold">{t(`home.steps.s${n}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {t(`home.steps.s${n}.desc`)}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* TRUST */}
        <section className="container mx-auto px-4 pb-20">
          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3">
            {(
              [
                ["privacy", LockKeyhole],
                ["ai", Bot],
                ["languages", Languages],
              ] as const
            ).map(([k, Icon]) => (
              <div key={k} className="bg-card p-6">
                <Icon className="h-5 w-5 text-primary" />
                <h3 className="mt-3 font-semibold">{t(`home.trust.${k}.title`)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {t(`home.trust.${k}.desc`)}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="container mx-auto px-4 pb-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-secondary px-6 py-10 text-secondary-foreground md:flex-row md:items-center md:px-12">
            <div>
              <h2 className="font-display text-2xl font-bold md:text-3xl">{t("home.cta.title")}</h2>
              <p className="mt-2 opacity-85">{t("home.cta.desc")}</p>
            </div>
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="bg-background text-foreground hover:bg-background/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90"
            >
              <Link to="/auth" search={{ mode: "signup" }}>
                {t("home.hero.cta")}
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
