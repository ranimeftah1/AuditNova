import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, History, Loader2, Mail, RotateCcw, UserCheck, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  decideG50Approval,
  inviteAccountant,
  listActivity,
  listMyAccountants,
  listPendingApprovals,
  revokeAccountant,
  type AccessRow,
} from "@/lib/client-access.functions";
import { ActivityList } from "@/components/ActivityList";
import { fmtMoney as fmt } from "@/lib/format-time";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/accountant")({
  head: () => ({
    meta: [{ title: tr("محاسبي — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: AccountantPage,
});

const STATUS: Record<
  AccessRow["status"],
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  pending: { label: "بانتظار القبول", variant: "outline" },
  active: { label: "يتابع ملفك", variant: "default" },
  declined: { label: "رفض الدعوة", variant: "destructive" },
  revoked: { label: "سُحبت الصلاحية", variant: "secondary" },
};

type Computed = {
  tva?: { net?: number };
  payroll?: { totalIrg?: number };
  ibs?: { acompte?: number };
  tls?: { amount?: number };
};

function AccountantPage() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listMyAccountants);
  const inviteFn = useTypedServerFn(inviteAccountant);
  const revokeFn = useTypedServerFn(revokeAccountant);
  const pendingFn = useTypedServerFn(listPendingApprovals);
  const decideFn = useTypedServerFn(decideG50Approval);
  const activityFn = useTypedServerFn(listActivity);

  const accountants = useQuery({ queryKey: ["my-accountants"], queryFn: () => listFn() });
  const pending = useQuery({ queryKey: ["pending-approvals"], queryFn: () => pendingFn() });
  const activity = useQuery({ queryKey: ["activity", "me"], queryFn: () => activityFn({}) });

  const [email, setEmail] = useState("");
  const [toRevoke, setToRevoke] = useState<AccessRow | null>(null);
  const [toReject, setToReject] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const invite = useMutation({
    mutationFn: () => inviteFn({ email }),
    onSuccess: (r) => {
      toast.success(
        r.hasAccount
          ? tr("أُرسلت الدعوة، ووصل المحاسب إشعار في حسابه")
          : tr("سُجّلت الدعوة: تظهر للمحاسب حين ينشئ حسابه بهذا البريد"),
      );
      setEmail("");
      qc.invalidateQueries({ queryKey: ["my-accountants"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => revokeFn({ id }),
    onSuccess: () => {
      toast.success(tr("سُحبت صلاحية المحاسب"));
      setToRevoke(null);
      qc.invalidateQueries({ queryKey: ["my-accountants"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const decide = useMutation({
    mutationFn: (v: { id: string; approve: boolean; note?: string }) => decideFn(v),
    onSuccess: (_r, v) => {
      toast.success(v.approve ? tr("تمت الموافقة على التصريح") : tr("أُعيد التصريح إلى المحاسب"));
      setToReject(null);
      setNote("");
      qc.invalidateQueries({ queryKey: ["pending-approvals"] });
      qc.invalidateQueries({ queryKey: ["activity"] });
      qc.invalidateQueries({ queryKey: ["g50-list"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const rows = accountants.data ?? [];
  const approvals = pending.data ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <UserCheck className="h-7 w-7 text-primary" />
          {tr("محاسبي")}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {tr(
            "ادعُ محاسبك ليعمل على ملفك مباشرة: يحضّر G50 وكشوف الأجور والفواتير والقيود، وأنت توافق. كل تغيير يُسجَّل باسم صاحبه.",
          )}
        </p>
      </div>

      {approvals.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-lg">{tr("تصاريح بانتظار موافقتك")}</CardTitle>
            <CardDescription>
              {tr("راجع الأرقام ثم وافق، أو أعد التصريح للمحاسب مع ملاحظة.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {approvals.map((a) => {
              const c = (a.computed_data ?? {}) as Computed;
              return (
                <div key={a.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        G50 {a.period_year}-{String(a.period_month).padStart(2, "0")}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {tr("حضّره {{name}}", { name: a.prepared_by_name })}
                        {a.deadline_date ? ` · ${tr("آخر أجل {{d}}", { d: a.deadline_date })}` : ""}
                      </p>
                    </div>
                    <p className="text-xl font-bold tabular-nums text-primary">
                      {fmt(Number(a.total_due))}
                    </p>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                    <div>
                      <dt className="text-muted-foreground">{tr("TVA الصافية")}</dt>
                      <dd className="tabular-nums">{fmt(Math.max(0, c.tva?.net ?? 0))}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">{tr("IRG على الأجور")}</dt>
                      <dd className="tabular-nums">{fmt(c.payroll?.totalIrg ?? 0)}</dd>
                    </div>
                    {(c.ibs?.acompte ?? 0) > 0 && (
                      <div>
                        <dt className="text-muted-foreground">{tr("التسبيق على الأرباح")}</dt>
                        <dd className="tabular-nums">{fmt(c.ibs?.acompte ?? 0)}</dd>
                      </div>
                    )}
                    {(c.tls?.amount ?? 0) > 0 && (
                      <div>
                        <dt className="text-muted-foreground">{tr("الرسم المحلي للتضامن")}</dt>
                        <dd className="tabular-nums">{fmt(c.tls?.amount ?? 0)}</dd>
                      </div>
                    )}
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      onClick={() => decide.mutate({ id: a.id, approve: true })}
                      disabled={decide.isPending}
                    >
                      <Check className="me-1 h-4 w-4" />
                      {tr("موافقة")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setToReject(a.id)}>
                      <RotateCcw className="me-1 h-4 w-4" />
                      {tr("إعادة للتعديل")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{tr("دعوة محاسب")}</CardTitle>
          <CardDescription>
            {tr("اكتب البريد الإلكتروني الذي يستعمله محاسبك على AuditNova (حساب احترافي).")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              invite.mutate();
            }}
          >
            <div className="flex-1">
              <Label htmlFor="acc-email">{tr("بريد المحاسب")}</Label>
              <Input
                id="acc-email"
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cabinet@exemple.dz"
                className="mt-1"
              />
            </div>
            <Button type="submit" disabled={invite.isPending || !email.includes("@")}>
              {invite.isPending ? (
                <Loader2 className="me-1 h-4 w-4 animate-spin" />
              ) : (
                <Mail className="me-1 h-4 w-4" />
              )}
              {tr("إرسال الدعوة")}
            </Button>
          </form>

          {rows.length > 0 && (
            <ul className="mt-6 divide-y rounded-lg border">
              {rows.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.name}</p>
                    <p className="truncate text-xs text-muted-foreground" dir="ltr">
                      {r.invite_email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS[r.status].variant}>{tr(STATUS[r.status].label)}</Badge>
                    {(r.status === "active" || r.status === "pending") && (
                      <Button size="sm" variant="ghost" onClick={() => setToRevoke(r)}>
                        <UserX className="me-1 h-4 w-4" />
                        {r.status === "active" ? tr("سحب الصلاحية") : tr("إلغاء الدعوة")}
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <History className="h-5 w-5 text-primary" />
            {tr("سجل التغييرات على ملفك")}
          </CardTitle>
          <CardDescription>
            {tr("من أضاف أو عدّل أو حذف تصريحاً أو فاتورة أو كشف أجر أو قيداً، ومتى.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityList items={activity.data} loading={activity.isLoading} />
        </CardContent>
      </Card>

      <AlertDialog open={Boolean(toRevoke)} onOpenChange={(v) => !v && setToRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tr("سحب صلاحية {{name}}؟", { name: toRevoke?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr(
                "لن يتمكن من فتح ملفك بعد الآن. ما حضّره يبقى في ملفك، ويمكنك دعوته من جديد لاحقاً.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => toRevoke && revoke.mutate(toRevoke.id)}>
              {tr("سحب الصلاحية")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(toReject)}
        onOpenChange={(v) => {
          if (!v) {
            setToReject(null);
            setNote("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("إعادة التصريح للتعديل")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("اكتب للمحاسب ما يجب تصحيحه. تصله الملاحظة في إشعار.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder={tr("مثلاً: أضف فاتورة المورد رقم 125")}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
            <Button
              onClick={() =>
                toReject && decide.mutate({ id: toReject, approve: false, note: note || undefined })
              }
              disabled={decide.isPending}
            >
              {tr("إعادة للتعديل")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
