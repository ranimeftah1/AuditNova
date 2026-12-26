import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Loader2, TriangleAlert } from "lucide-react";
import { NumberInput } from "@/components/memo/NumberInput";
import { MONTH_NAMES, REQUEST_STATES } from "@/components/plans/words";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { dz } from "@/lib/dz";
import { fmtDate } from "@/lib/format-time";
import {
  PAID_PLANS,
  periodEnd,
  PLANS,
  salesOpen,
  type Months,
  type PlanSettings,
} from "@/lib/plans";
import {
  adminDecideRequest,
  adminSavePlanSettings,
  adminSubscriptions,
  type AdminRequest,
} from "@/lib/subscription.functions";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/admin/subscriptions")({
  component: AdminSubscriptions,
});

const KEY = ["admin-subscriptions"];

function AdminSubscriptions() {
  const readFn = useTypedServerFn(adminSubscriptions);
  const { data, error } = useQuery({ queryKey: KEY, queryFn: () => readFn() });
  if (error) return <p className="text-sm text-destructive">{tr((error as Error).message)}</p>;
  if (!data) return <Skeleton className="h-64" />;
  const waiting = data.requests.filter((r) => r.status === "pending");
  const past = data.requests.filter((r) => r.status !== "pending");
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-6">
        <section className="space-y-3">
          <h2 className="text-lg font-bold">
            {tr("طلبات تنتظر")} <span className="tabular-nums">({waiting.length})</span>
          </h2>
          {waiting.length === 0 ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              {salesOpen(data.settings)
                ? tr("لا يوجد طلب ينتظر. يظهر هنا كل طلب جديد، ويصلك إشعار.")
                : tr(
                    "الاشتراكات غير مفتوحة: كل شيء مجاني للجميع. تُفتح الطلبات عندما تكتب أول يوم للاشتراكات وتحفظ.",
                  )}
            </p>
          ) : (
            <ul className="space-y-3">
              {waiting.map((r) => (
                <Waiting key={r.id} request={r} settings={data.settings} />
              ))}
            </ul>
          )}
        </section>
        {past.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-lg font-bold">{tr("ما عولج من قبل")}</h2>
            <ul className="rounded-xl border bg-card px-4">
              {past.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap justify-between gap-x-4 border-t py-3 text-sm first:border-t-0"
                >
                  <span>
                    <bdi className="font-medium">{r.name}</bdi> — {tr(PLANS[r.plan].name)}،{" "}
                    {tr(MONTH_NAMES[r.months as Months])}،{" "}
                    {tr("{{v0}} دج", { v0: dz(r.amount_dzd) })}
                  </span>
                  <span className="text-muted-foreground">
                    {tr(REQUEST_STATES[r.status])} — {fmtDate(r.decided_at ?? r.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <Settings key={JSON.stringify(data.settings)} saved={data.settings} />
    </div>
  );
}

function Waiting({ request: r, settings }: { request: AdminRequest; settings: PlanSettings }) {
  const qc = useQueryClient();
  const decideFn = useTypedServerFn(adminDecideRequest);
  const [answer, setAnswer] = useState("");
  const [asked, setAsked] = useState(false);
  const decide = useMutation({
    mutationFn: (approve: boolean) => decideFn({ id: r.id, approve, answer }),
    onSuccess: (_, approve) => {
      toast.success(approve ? tr("فُعّل الاشتراك، ووصل إشعار لصاحبه") : tr("رُفض الطلب مع السبب"));
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const until = fmtDate(periodEnd(r.months, r.paidUntil, settings).toISOString());
  const id = `answer-${r.id}`;
  return (
    <li className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            <bdi>{r.name}</bdi>
          </p>
          <p dir="ltr" className="text-start text-sm text-muted-foreground rtl:text-end">
            {[r.email, r.phone].filter(Boolean).join("  ")}
          </p>
        </div>
        <p className="text-end">
          <strong className="text-lg">{tr("{{v0}} دج", { v0: dz(r.amount_dzd) })}</strong>
          <span className="block text-sm text-muted-foreground">
            {tr(PLANS[r.plan].name)}، {tr(MONTH_NAMES[r.months as Months])} —{" "}
            {fmtDate(r.created_at)}
          </span>
        </p>
      </div>
      {r.note && (
        <p dir="auto" className="rounded-lg bg-muted/60 p-3 text-sm">
          {r.note}
        </p>
      )}
      {r.receipt ? (
        <a
          href={r.receipt}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-semibold text-primary underline"
        >
          {tr("افتح وصل الدفع")} <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      ) : (
        <p className="flex items-center gap-1.5 text-sm">
          <TriangleAlert className="h-4 w-4 text-warning" aria-hidden /> {tr("لم يرفع وصلاً بعد")}
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor={id}>{tr("رسالة لصاحب الطلب (مطلوبة عند الرفض)")}</Label>
        <Textarea
          id={id}
          rows={2}
          maxLength={1000}
          aria-invalid={asked && !answer.trim()}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
        />
        {asked && !answer.trim() && (
          <p className="text-sm text-destructive">{tr("اكتب السبب حتى يعرف ما عليه أن يصحّح.")}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={decide.isPending} onClick={() => decide.mutate(true)}>
          {decide.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {tr("فعّل إلى غاية {{v0}}", { v0: until })}
        </Button>
        <Button
          variant="outline"
          disabled={decide.isPending}
          onClick={() => {
            setAsked(true);
            if (answer.trim()) decide.mutate(false);
            else document.getElementById(id)?.focus();
          }}
        >
          {tr("ارفض الطلب")}
        </Button>
      </div>
    </li>
  );
}

/** Prices, payment details, and the day the limits start: all hers to decide. */
function Settings({ saved }: { saved: PlanSettings }) {
  const qc = useQueryClient();
  const saveFn = useTypedServerFn(adminSavePlanSettings);
  const [s, setS] = useState(saved);
  const save = useMutation({
    mutationFn: () => saveFn(s),
    onSuccess: () => {
      toast.success(tr("حُفظت الإعدادات. تظهر للأعضاء خلال دقيقة."));
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const pay = (patch: Partial<PlanSettings["payment"]>) =>
    setS({ ...s, payment: { ...s.payment, ...patch } });
  const field = (id: keyof PlanSettings["payment"], label: string, max: number, ltr = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`pay-${id}`}>{label}</Label>
      <Input
        id={`pay-${id}`}
        dir={ltr ? "ltr" : "auto"}
        maxLength={max}
        value={s.payment[id]}
        onChange={(e) => pay({ [id]: e.target.value })}
      />
    </div>
  );
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-5 rounded-xl border bg-card p-5"
    >
      <h2 className="text-lg font-bold">{tr("الأسعار والدفع")}</h2>
      <div className="space-y-3">
        {PAID_PLANS.map((p) => (
          <div key={p} className="space-y-1.5">
            <Label htmlFor={`price-${p}`}>
              {tr("باقة «{{v0}}»، دج في الشهر", { v0: tr(PLANS[p].name) })}
            </Label>
            <NumberInput
              id={`price-${p}`}
              max={1_000_000}
              value={s.prices[p]}
              onChange={(n) => setS({ ...s, prices: { ...s.prices, [p]: Math.round(n) } })}
            />
          </div>
        ))}
        <div className="space-y-1.5">
          <Label htmlFor="year-months">{tr("السنة بثمن كم شهر؟")}</Label>
          <Input
            id="year-months"
            type="number"
            min={6}
            max={12}
            value={s.yearMonths}
            onChange={(e) => setS({ ...s, yearMonths: Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="space-y-1.5 border-t pt-4">
        <Label htmlFor="limits-from">{tr("أول يوم للاشتراكات")}</Label>
        <Input
          id="limits-from"
          type="date"
          aria-describedby="limits-help"
          value={s.limitsFrom ?? ""}
          onChange={(e) => setS({ ...s, limitsFrom: e.target.value || null })}
        />
        <p id="limits-help" className="text-sm text-muted-foreground">
          {tr(
            "قبل هذا اليوم كل شيء مفتوح للجميع. اتركه فارغاً إلى أن يتقرر التاريخ. بعده، من انتهت تجربته ولم يشترك ينتقل إلى الباقة المجانية، ولا يُغلق عليه أي ملف. ومن يدفع مبكراً تبدأ مدته من هذا اليوم.",
          )}
        </p>
      </div>
      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">{tr("حساب الدفع")}</h3>
        <p className="flex gap-2 rounded-lg bg-warning/10 p-3 text-sm">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          {tr(
            "استقبال المال من الزبائن يحتاج صفة قانونية: بطاقة مقاول ذاتي أو سجل تجاري. ما دامت الخانات فارغة، يرسل الأعضاء طلبهم دون دفع.",
          )}
        </p>
        {field("holder", tr("اسم صاحب الحساب"), 120)}
        {field("ccp", "CCP", 60, true)}
        {field("rip", "RIP", 60, true)}
        <div className="space-y-1.5">
          <Label htmlFor="pay-note">{tr("تعليمات للزبون")}</Label>
          <Textarea
            id="pay-note"
            rows={3}
            maxLength={600}
            value={s.payment.note}
            onChange={(e) => pay({ note: e.target.value })}
          />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
        {tr("احفظ الإعدادات")}
      </Button>
    </form>
  );
}
