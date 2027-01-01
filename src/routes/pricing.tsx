import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { yearSaving } from "@/components/plans/words";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import type { AccountType } from "@/lib/account-types";
import { dz } from "@/lib/dz";
import { fmtDate } from "@/lib/format-time";
import { amountFor, isPaid, limitsOn, PAID_PLANS, PLANS, type PlanId } from "@/lib/plans";
import { publicPrices } from "@/lib/subscription.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/pricing")({
  loader: () => publicPrices(),
  head: () => ({
    meta: [
      { title: "Pricing — AuditNova" },
      {
        name: "description",
        content:
          "One plan for each kind of account. Free for students, professors and investors; monthly or yearly plans for projects, companies and accounting offices in Algeria.",
      },
      { property: "og:title", content: "Pricing — AuditNova" },
      {
        property: "og:description",
        content: "Free to study and to invest. Simple plans for companies and their accountants.",
      },
    ],
    links: [{ rel: "canonical", href: "/pricing" }],
  }),
  component: PricingPage,
});

/** The kind of account each button opens in the sign-up form. */
const KIND: Partial<Record<PlanId, AccountType>> = {
  academic: "academic",
  investor: "investor",
  office: "professional",
};
const FREE_PLANS: PlanId[] = ["academic", "investor"];
const COLUMNS: PlanId[] = ["free", "project", "business", "office", "academic", "investor"];

const QUESTIONS: [string, string][] = [
  [
    "ماذا يحدث بعد التجربة؟",
    "تنتقل إلى الباقة المجانية وحدك، دون أن تدفع شيئاً. لا نطلب رقم بطاقتك أبداً.",
  ],
  [
    "هل تُغلق ملفاتي إذا توقفت عن الدفع؟",
    "لا. كل ما سجّلته يبقى مفتوحاً: تقرؤه وتعدّله وتطبعه. الباقة تحدد فقط كم تضيف كل شهر.",
  ],
  [
    "كيف أدفع؟",
    "من صفحة «اشتراكي» في حسابك: ترسل الطلب، تدفع بالبريد أو البنك، وترفع صورة الوصل. نفعّل الباقة بعد التحقق.",
  ],
  ["أنا جامعة أو هيئة. هل لكم عرض؟", "نعم، حسب عدد الطلبة والأساتذة. راسلنا من صفحة «اتصل بنا»."],
];

function PricingPage() {
  const settings = Route.useLoaderData();
  const { user } = useAuth();
  const started = limitsOn(settings);
  const saving = yearSaving(settings.yearMonths);

  const action = (plan: PlanId) =>
    user ? (
      <Link to="/dashboard/subscription">{tr("افتح اشتراكي")}</Link>
    ) : (
      <Link to="/auth" search={{ mode: "signup", as: KIND[plan] }}>
        {isPaid(plan) && started ? tr("جرّب 14 يوماً") : tr("أنشئ حساباً مجانياً")}
      </Link>
    );

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="container mx-auto flex-1 space-y-16 px-4 py-14">
        <section className="space-y-8">
          <div className="max-w-2xl">
            <h1 className="text-4xl font-bold md:text-5xl">{tr("باقة لكل نوع حساب")}</h1>
            <p className="mt-3 text-lg text-muted-foreground">
              {tr("الدراسة والاستثمار مجانيان. تدفع فقط إذا كنت تدير مؤسسة أو ملفات زبائن.")}
            </p>
            {!started && (
              <p className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4 font-medium">
                {settings.limitsFrom
                  ? tr("كل الباقات مفتوحة مجاناً إلى غاية {{v0}}.", {
                      v0: fmtDate(`${settings.limitsFrom}T12:00:00`),
                    })
                  : tr("كل الباقات مفتوحة مجاناً الآن. نُعلمك داخل المنصة قبل بداية الاشتراكات.")}
              </p>
            )}
          </div>

          <ul className="grid gap-5 lg:grid-cols-3">
            {PAID_PLANS.map((id) => {
              const plan = PLANS[id];
              return (
                <li key={id} className="flex flex-col rounded-2xl border bg-card p-6">
                  <h2 className="text-xl font-bold">{tr(plan.name)}</h2>
                  <p className="text-muted-foreground">{tr(plan.who)}</p>
                  <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
                    <span className="text-4xl font-bold">
                      {tr("{{v0}} دج", { v0: dz(settings.prices[id]) })}
                    </span>
                    <span className="text-muted-foreground">{tr("في الشهر")}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {tr("أو {{v0}} دج في السنة", { v0: dz(amountFor(id, 12, settings)) })}
                    {saving && ` (${saving})`}
                  </p>
                  <Features items={plan.features} />
                  <Button asChild className="mt-6">
                    {action(id)}
                  </Button>
                </li>
              );
            })}
          </ul>

          <ul className="grid gap-5 md:grid-cols-2">
            {FREE_PLANS.map((id) => {
              const plan = PLANS[id];
              return (
                <li key={id} className="flex flex-col rounded-2xl border bg-card p-6">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold">{tr(plan.name)}</h2>
                      <p className="text-muted-foreground">{tr(plan.who)}</p>
                    </div>
                    <p className="text-2xl font-bold">{tr("مجاني")}</p>
                  </div>
                  <Features items={plan.features} />
                  <Button asChild variant="outline" className="mt-6 self-start">
                    {action(id)}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-bold">{tr("ما تضيفه مع كل باقة")}</h2>
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[46rem] text-sm">
              <thead>
                <tr className="border-b">
                  <td className="p-4" />
                  {COLUMNS.map((id) => (
                    <th key={id} scope="col" className="p-4 text-start font-semibold">
                      {tr(PLANS[id].name)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["فواتير في الشهر", "invoices"],
                    ["كشوف أجر في الشهر", "payslips"],
                    ["ملفات زبائن تعمل عليها", "clients"],
                    ["أسئلة للمساعد وصور فواتير في اليوم", "assistant"],
                  ] as const
                ).map(([label, key]) => (
                  <tr key={key} className="border-b last:border-0">
                    <th scope="row" className="p-4 text-start font-medium">
                      {tr(label)}
                    </th>
                    {COLUMNS.map((id) => {
                      const n = PLANS[id].limits[key];
                      // A row that does not concern an account says so instead of "no limit".
                      const foreign =
                        (key === "clients" && id !== "office" && id !== "free") ||
                        (id === "investor" && key !== "assistant");
                      return (
                        <td
                          key={id}
                          className={cn("p-4 tabular-nums", foreign && "text-muted-foreground")}
                        >
                          {foreign ? "—" : n === null ? tr("دون حد") : n}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {tr(
              "الباقة المجانية هي ما يبقى لكل مؤسسة أو مكتب بعد التجربة. المساعد خدمة خارجية: قد لا يجيب في أوقات الضغط، ونقول ذلك بوضوح.",
            )}
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-bold">{tr("أسئلة قبل الاشتراك")}</h2>
          <dl className="grid gap-x-10 gap-y-6 md:grid-cols-2">
            {QUESTIONS.map(([q, a]) => (
              <div key={q}>
                <dt className="font-semibold">{tr(q)}</dt>
                <dd className="mt-1 text-muted-foreground">{tr(a)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function Features({ items }: { items: string[] }) {
  return (
    <ul className="mt-5 flex-1 space-y-2">
      {items.map((f) => (
        <li key={f} className="flex items-start gap-2">
          <Check className="mt-1 h-4 w-4 shrink-0 text-success" aria-hidden />
          <span>{tr(f)}</span>
        </li>
      ))}
    </ul>
  );
}
