import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Clock, Copy, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteSupervisor, mySupervisors, removeSupervisor } from "@/lib/supervision.functions";
import { friendlyFormError } from "@/lib/form-errors";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

const KEY = ["my-supervisors"];

export function useSupervisors() {
  const listFn = useTypedServerFn(mySupervisors);
  const query = useQuery({ queryKey: KEY, queryFn: () => listFn() });
  return { ...query, supervised: (query.data ?? []).some((s) => s.status === "active") };
}

/** Invite the supervisor, see who has accepted, and end the access. */
export function SupervisorCard() {
  const qc = useQueryClient();
  const { data } = useSupervisors();
  const inviteFn = useTypedServerFn(inviteSupervisor);
  const removeFn = useTypedServerFn(removeSupervisor);
  const [email, setEmail] = useState("");
  const [stranger, setStranger] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: () => inviteFn({ email }),
    onSuccess: (r) => {
      // Someone who has no account yet gets the link from the student.
      setStranger(r.member ? null : email.trim());
      if (r.member) toast.success(tr("وصلت الدعوة إلى المشرف"));
      setEmail("");
      return qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (e: Error) =>
      toast.error(tr(friendlyFormError(e, { email: tr("البريد الإلكتروني") }))),
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (email.trim() && !invite.isPending) invite.mutate();
  };
  const message = tr(
    "السلام عليكم، أدعوكم للإشراف على مذكرتي في AuditNova. أنشئوا حساب أستاذ مجاني بهذا البريد، وستجدون الدعوة في صفحة «الإشراف»: {{v0}}",
    { v0: typeof window === "undefined" ? "" : window.location.origin },
  );

  return (
    <section id="supervisor" className="scroll-mt-20 space-y-3 rounded-2xl border bg-card p-5">
      <div>
        <h2 className="font-bold">{tr("المشرف")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("يقرأ ملفك ويترك ملاحظاته. لا يستطيع تعديله.")}
        </p>
      </div>
      {(data ?? []).length > 0 && (
        <ul className="space-y-2">
          {data!.map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  <bdi>{s.name}</bdi>
                </p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  {s.status === "active" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-success" aria-hidden /> {tr("يتابع ملفك")}
                    </>
                  ) : s.status === "pending" ? (
                    <>
                      <Clock className="h-3.5 w-3.5" aria-hidden /> {tr("لم يجب بعد")}
                    </>
                  ) : (
                    tr("اعتذر عن الدعوة")
                  )}
                </p>
              </div>
              {s.status !== "declined" && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={tr("إنهاء وصول {{v0}} إلى ملفي", { v0: s.name })}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(s.id)}
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="space-y-1.5">
        <Label htmlFor="supervisor-email">{tr("بريد المشرف")}</Label>
        <div className="flex gap-2">
          <Input
            id="supervisor-email"
            type="email"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending ? <Loader2 className="animate-spin" /> : tr("ادعُ")}
          </Button>
        </div>
      </form>
      {stranger && (
        <div
          role="status"
          className="space-y-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm"
        >
          <p>
            {tr("لا يوجد حساب بالعنوان {{v0}} بعد. أرسل له هذه الرسالة بنفسك:", { v0: stranger })}
          </p>
          <p className="rounded bg-background/60 p-2">{message}</p>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void navigator.clipboard
                .writeText(message)
                .then(() => toast.success(tr("نُسخت الرسالة")))
                .catch(() => toast.error(tr("لم تُنسخ. حدّد النص وانسخه بيدك.")))
            }
          >
            <Copy aria-hidden /> {tr("انسخ الرسالة")}
          </Button>
        </div>
      )}
    </section>
  );
}
