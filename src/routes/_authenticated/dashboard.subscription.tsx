import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Loader2, Paperclip } from "lucide-react";
import { MONTH_NAMES, REQUEST_STATES, yearSaving } from "@/components/plans/words";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { dz } from "@/lib/dz";
import { fmtDate } from "@/lib/format-time";
import {
  amountFor,
  isPaid,
  MONTH_CHOICES,
  PLANS,
  salesOpen,
  type Months,
  type PaidPlan,
  type PlanSettings,
} from "@/lib/plans";
import { getCurrentUser, loadSupabase } from "@/lib/session";
import { daysLeft } from "@/lib/student/progress";
import {
  attachReceipt,
  cancelRequest,
  mySubscription,
  requestSubscription,
  type MySubscription,
} from "@/lib/subscription.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export const Route = createFileRoute("/_authenticated/dashboard/subscription")({
  head: () => ({
    meta: [{ title: tr("اشتراكي — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: SubscriptionPage,
});

const KEY = ["my-subscription"];
function SubscriptionPage() {
  const readFn = useTypedServerFn(mySubscription);
  const { data, isError, refetch } = useQuery({ queryKey: KEY, queryFn: () => readFn() });

  if (isError) {
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 p-6">
        <p>{tr("تعذّر التحميل. تأكد من الاتصال ثم حاول مرة أخرى.")}</p>
        <Button onClick={() => void refetch()}>{tr("حاول مرة أخرى")}</Button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }
  const { own } = data.entitlement;
  const pending = data.requests.find((r) => r.status === "pending");
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <h1 className="text-2xl font-bold">{tr("اشتراكي")}</h1>
      <Current data={data} />
      {isPaid(own) &&
        (pending ? (
          <Pending request={pending} settings={data.settings} />
        ) : salesOpen(data.settings) ? (
          <Subscribe plan={own} settings={data.settings} active={data.entitlement.state} />
        ) : (
          <Later plan={own} settings={data.settings} />
        ))}
      <History requests={data.requests.filter((r) => r.status !== "pending")} />
      <p className="text-sm text-muted-foreground">
        {tr("نوع حسابك لم يعد يناسب نشاطك؟")}{" "}
        <Link to="/contact" className="font-semibold text-primary underline">
          {tr("راسلنا لنغيّره معك")}
        </Link>
      </p>
    </div>
  );
}

/** The plan in force, until when, and what is used of it. */
function Current({ data }: { data: MySubscription }) {
  const { entitlement: e, usage, limits } = data;
  const own = PLANS[e.own];
  const day = e.until ? fmtDate(e.until.length === 10 ? `${e.until}T12:00:00` : e.until) : "";
  const left = e.until ? daysLeft(e.until.slice(0, 10)) : null;
  const words = {
    included: tr("باقتك مجانية، دون أجل."),
    open: e.until
      ? tr("كل شيء مفتوح مجاناً إلى غاية {{v0}}.", { v0: day })
      : tr("كل شيء مفتوح مجاناً الآن. نُعلمك هنا قبل بداية الاشتراكات."),
    trial: tr("تجربة مجانية إلى غاية {{v0}}.", { v0: day }),
    active: e.until ? tr("اشتراكك مفعّل إلى غاية {{v0}}.", { v0: day }) : tr("اشتراكك مفعّل."),
    free: tr("أنت الآن على الباقة المجانية. كل ما سجّلته مفتوح، والإضافة محدودة كل شهر."),
  }[e.state];
  const meters = (
    [
      ["assistant", "أسئلة المساعد اليوم"],
      ["invoices", "فواتير هذا الشهر"],
      ["payslips", "كشوف أجر هذا الشهر"],
      ["clients", "ملفات زبائن"],
    ] as const
  ).filter(
    ([key]) =>
      key === "assistant" || (isPaid(e.own) && (key === "clients" ? e.own === "office" : true)),
  );
  return (
    <section className="rounded-2xl bg-secondary p-5 text-secondary-foreground md:p-7">
      <p className="opacity-90">{e.state === "free" ? tr("الباقة المجانية") : tr("باقتك")}</p>
      <h2 className="text-3xl font-bold">{tr(e.state === "free" ? PLANS.free.name : own.name)}</h2>
      <p className="mt-2">
        {words}
        {left !== null &&
          left >= 0 &&
          left <= 10 &&
          (e.state === "trial" || e.state === "active") && (
            <strong className="ms-1">
              {left <= 1
                ? tr("ينتهي قريباً جداً.")
                : left === 2
                  ? tr("باقي يومان.")
                  : tr("باقي {{v0}} أيام.", { v0: left })}
            </strong>
          )}
      </p>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {meters.map(([key, label]) => {
          const max = limits[key];
          const n = usage[key];
          return (
            <div key={key}>
              <dt className="text-sm opacity-90">{tr(label)}</dt>
              <dd className="mt-0.5 font-semibold tabular-nums">
                {max === null
                  ? tr("{{v0}}، دون حد", { v0: n })
                  : tr("{{v0}} من {{v1}}", { v0: n, v1: max })}
              </dd>
              {max !== null && (
                <span
                  aria-hidden
                  className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white/20"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      n >= max ? "bg-amber-400" : "bg-emerald-400",
                    )}
                    style={{ width: `${Math.min(100, (n / max) * 100)}%` }}
                  />
                </span>
              )}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function Subscribe({
  plan,
  settings,
  active,
}: {
  plan: PaidPlan;
  settings: PlanSettings;
  active: string;
}) {
  const qc = useQueryClient();
  const askFn = useTypedServerFn(requestSubscription);
  const [months, setMonths] = useState<Months>(12);
  const [note, setNote] = useState("");
  const ask = useMutation({
    mutationFn: () => askFn({ months, note }),
    onSuccess: () => {
      toast.success(tr("وصل طلبك. أكمل الدفع ثم أضف الوصل."));
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const info = PLANS[plan];
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        ask.mutate();
      }}
      className="grid gap-6 rounded-2xl border bg-card p-5 md:grid-cols-[minmax(0,1fr)_18rem] md:p-6"
    >
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold">
            {active === "active"
              ? tr("مدّد باقة «{{v0}}»", { v0: tr(info.name) })
              : tr("اشترك في باقة «{{v0}}»", { v0: tr(info.name) })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {tr("المدة الجديدة تُضاف إلى ما بقي لك، ولا يتجدد الدفع وحده.")}
          </p>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">{tr("المدة")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {MONTH_CHOICES.map((m) => (
              <label
                key={m}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 focus-within:ring-2 focus-within:ring-ring",
                  months === m ? "border-primary bg-primary/10" : "hover:bg-muted",
                )}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="months"
                    checked={months === m}
                    onChange={() => setMonths(m)}
                  />
                  {tr(MONTH_NAMES[m])}
                </span>
                <span className="text-end">
                  <strong>{tr("{{v0}} دج", { v0: dz(amountFor(plan, m, settings)) })}</strong>
                  {m === 12 && (
                    <span className="block text-xs text-muted-foreground">
                      {yearSaving(settings.yearMonths)}
                    </span>
                  )}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="request-note">{tr("ملاحظة (اختياري)")}</Label>
          <Textarea
            id="request-note"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={ask.isPending}>
          {ask.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {tr("أرسل الطلب")}
        </Button>
      </div>
      <Contents plan={plan} />
    </form>
  );
}

function Contents({ plan }: { plan: PaidPlan }) {
  const { features, limits } = PLANS[plan];
  const lines = [
    ...features.map((f) => tr(f)),
    tr("{{v0}} سؤالاً للمساعد في اليوم", { v0: limits.assistant }),
  ];
  return (
    <ul className="space-y-2 self-start rounded-xl bg-muted/50 p-4 text-sm">
      {lines.map((line) => (
        <li key={line} className="flex gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {line}
        </li>
      ))}
    </ul>
  );
}

/** Before the first day is decided: the price, and nothing to send or pay. */
function Later({ plan, settings }: { plan: PaidPlan; settings: PlanSettings }) {
  const saving = yearSaving(settings.yearMonths);
  return (
    <section className="grid gap-6 rounded-2xl border bg-card p-5 md:grid-cols-[minmax(0,1fr)_18rem] md:p-6">
      <div>
        <h2 className="text-lg font-bold">{tr("عندما تبدأ الاشتراكات")}</h2>
        <p className="mt-3 text-2xl font-bold">
          {tr("{{v0}} دج في الشهر", { v0: dz(settings.prices[plan]) })}
        </p>
        <p className="text-muted-foreground">
          {tr("أو {{v0}} دج في السنة", { v0: dz(amountFor(plan, 12, settings)) })}
          {saving && ` (${saving})`}
        </p>
        <p className="mt-4">
          {tr("لا تطلب ولا تدفع شيئاً الآن. وإذا لم تشترك لاحقاً، تبقى ملفاتك مفتوحة.")}
        </p>
      </div>
      <Contents plan={plan} />
    </section>
  );
}

type Request = MySubscription["requests"][number];

/** A request that waits: how to pay, and the receipt. */
function Pending({ request, settings }: { request: Request; settings: PlanSettings }) {
  const qc = useQueryClient();
  const attachFn = useTypedServerFn(attachReceipt);
  const cancelFn = useTypedServerFn(cancelRequest);
  const refresh = () => qc.invalidateQueries({ queryKey: KEY });
  const { ccp, rip, holder, note } = settings.payment;

  const send = useMutation({
    mutationFn: async (file: File) => {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!["jpg", "jpeg", "png", "webp", "pdf"].includes(ext)) {
        throw new Error("اختر صورة (JPG أو PNG) أو ملف PDF");
      }
      if (file.size > 5 * 1024 * 1024) throw new Error("الملف أكبر من 5 ميغابايت");
      const user = await getCurrentUser();
      if (!user) throw new Error("انتهت الجلسة. سجّل الدخول من جديد.");
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await (await loadSupabase()).storage.from("receipts").upload(path, file);
      if (error) throw new Error("لم يُرفع الملف. تأكد من الاتصال ثم حاول مرة أخرى.");
      await attachFn({ id: request.id, path });
    },
    onSuccess: () => {
      toast.success(tr("وصلنا الوصل. نتحقق منه ونفعّل باقتك."));
      return refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const cancel = useMutation({
    mutationFn: () => cancelFn({ id: request.id }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <section className="space-y-5 rounded-2xl border border-primary/40 bg-card p-5 md:p-6">
      <div>
        <h2 className="text-lg font-bold">{tr("طلبك ينتظر")}</h2>
        <p>
          {tr("باقة «{{v0}}»، {{v1}}، بمبلغ {{v2}} دج.", {
            v0: tr(PLANS[request.plan as PaidPlan].name),
            v1: tr(MONTH_NAMES[request.months as Months]),
            v2: dz(request.amount_dzd),
          })}
        </p>
      </div>
      {ccp || rip ? (
        <div className="rounded-xl bg-muted/60 p-4">
          <h3 className="font-semibold">{tr("ادفع إلى هذا الحساب")}</h3>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            {holder && (
              <>
                <dt className="text-muted-foreground">{tr("الاسم")}</dt>
                <dd>{holder}</dd>
              </>
            )}
            {ccp && (
              <>
                <dt className="text-muted-foreground">CCP</dt>
                <dd dir="ltr" className="select-all text-start font-semibold tabular-nums">
                  {ccp}
                </dd>
              </>
            )}
            {rip && (
              <>
                <dt className="text-muted-foreground">RIP</dt>
                <dd
                  dir="ltr"
                  className="select-all break-all text-start font-semibold tabular-nums"
                >
                  {rip}
                </dd>
              </>
            )}
          </dl>
          {note && <p className="mt-2 whitespace-pre-wrap text-sm">{note}</p>}
        </div>
      ) : (
        <p className="rounded-xl bg-muted/60 p-4">
          {tr("لا تدفع شيئاً الآن. نراسلك بطريقة الدفع داخل المنصة وعلى بريدك.")}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {(ccp || rip || request.receipt_path) && (
          <label
            className={cn(
              "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring hover:bg-muted",
              !request.receipt_path &&
                "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
              send.isPending && "pointer-events-none opacity-60",
            )}
          >
            {send.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Paperclip className="h-4 w-4" aria-hidden />
            )}
            {request.receipt_path ? tr("بدّل الوصل") : tr("أضف وصل الدفع")}
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) send.mutate(file);
              }}
            />
          </label>
        )}
        <Button variant="ghost" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
          {tr("ألغِ الطلب")}
        </Button>
        {request.receipt_path && (
          <p role="status" className="flex items-center gap-1.5 text-sm">
            <Check className="h-4 w-4 text-success" aria-hidden /> {tr("الوصل عندنا، نتحقق منه.")}
          </p>
        )}
      </div>
    </section>
  );
}

function History({ requests }: { requests: Request[] }) {
  if (!requests.length) return null;
  return (
    <section className="rounded-2xl border bg-card p-5 md:p-6">
      <h2 className="text-lg font-bold">{tr("طلباتي السابقة")}</h2>
      <ul className="mt-2">
        {requests.map((r) => (
          <li key={r.id} className="border-t py-3 first:border-t-0">
            <p className="flex flex-wrap justify-between gap-x-4">
              <span>
                {tr("باقة «{{v0}}»، {{v1}}، بمبلغ {{v2}} دج.", {
                  v0: tr(PLANS[r.plan as PaidPlan].name),
                  v1: tr(MONTH_NAMES[r.months as Months]),
                  v2: dz(r.amount_dzd),
                })}
              </span>
              <span className="text-muted-foreground">
                {tr(REQUEST_STATES[r.status])} — {fmtDate(r.decided_at ?? r.created_at)}
              </span>
            </p>
            {r.answer && (
              <p dir="auto" className="mt-1 text-sm">
                {r.answer}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
