import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Reply, RotateCcw, Trash2 } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  adminDeleteContactMessage,
  adminListContactMessages,
  adminSetContactHandled,
  type ContactMessage,
} from "@/lib/contact.functions";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { dateLocale, tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/messages")({
  component: AdminMessages,
});

/** The answer is written in the language of the page the person wrote from. */
const SUBJECT: Record<string, string> = {
  ar: "رد على رسالتك إلى AuditNova",
  fr: "Réponse à votre message à AuditNova",
  en: "Our answer to your message to AuditNova",
};

function replyLink(m: ContactMessage) {
  const subject = SUBJECT[m.locale] ?? SUBJECT.ar;
  return `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(subject)}`;
}

function AdminMessages() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(adminListContactMessages);
  const handleFn = useTypedServerFn(adminSetContactHandled);
  const deleteFn = useTypedServerFn(adminDeleteContactMessage);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-messages"],
    queryFn: () => listFn(),
  });
  const [handled, setHandled] = useState(false);
  const [deleting, setDeleting] = useState<ContactMessage | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-messages"] });

  const mark = useMutation({
    mutationFn: (m: ContactMessage) => handleFn({ id: m.id, handled: !m.handled_at }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ id }),
    onSuccess: () => {
      toast.success(tr("حُذفت الرسالة"));
      setDeleting(null);
      return refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const copy = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success(tr("نُسخ العنوان"));
    } catch {
      toast.error(tr("لم يُنسخ العنوان. حدّده وانسخه بيدك."));
    }
  };

  const all = data ?? [];
  const shown = all.filter((m) => Boolean(m.handled_at) === handled);
  const views = [
    { value: false, label: tr("في انتظار الرد"), count: all.filter((m) => !m.handled_at).length },
    { value: true, label: tr("تم الرد عليها"), count: all.filter((m) => m.handled_at).length },
  ];

  return (
    <div className="space-y-4 max-w-3xl">
      <p className="text-sm text-muted-foreground">
        {tr(
          "ما يكتبه الزوار في صفحة «اتصل بنا». الرد يخرج من بريدك أنت. تُمحى الرسائل بعد 12 شهراً.",
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {views.map((v) => (
          <Button
            key={String(v.value)}
            size="sm"
            variant={handled === v.value ? "default" : "outline"}
            aria-pressed={handled === v.value}
            onClick={() => setHandled(v.value)}
          >
            {v.label}
            <span className="ms-1.5 tabular-nums">{v.count}</span>
          </Button>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}
      {isLoading && <Skeleton className="h-32" />}
      {data && shown.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {handled ? tr("لم تُعالج أي رسالة بعد.") : tr("لا توجد رسالة تنتظر الرد.")}
        </p>
      )}

      <ul className="space-y-3">
        {shown.map((m) => (
          <li key={m.id}>
            <Card>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <div className="min-w-0">
                    <p className="font-medium">
                      <bdi>{m.name}</bdi>
                    </p>
                    <p className="break-all text-sm text-muted-foreground">
                      <bdi dir="ltr">{m.email}</bdi>
                    </p>
                  </div>
                  <time dateTime={m.created_at} className="text-xs text-muted-foreground">
                    {new Date(m.created_at).toLocaleString(dateLocale(), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </time>
                </div>
                <p dir="auto" className="whitespace-pre-wrap break-words text-sm">
                  {m.message}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <a href={replyLink(m)}>
                      <Reply aria-hidden /> {tr("الرد بالبريد")}
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copy(m.email)}>
                    <Copy aria-hidden /> {tr("نسخ العنوان")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={mark.isPending && mark.variables?.id === m.id}
                    onClick={() => mark.mutate(m)}
                  >
                    {m.handled_at ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                    {m.handled_at ? tr("إعادتها إلى الانتظار") : tr("نقلها إلى «تم الرد عليها»")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleting(m)}
                  >
                    <Trash2 aria-hidden /> {tr("حذف")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tr("حذف رسالة {{v0}}؟", { v0: deleting?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {tr("تُمحى الرسالة والعنوان نهائياً، ولا يمكن استرجاعهما.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("الإبقاء عليها")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deleting) remove.mutate(deleting.id);
              }}
            >
              {tr("حذف الرسالة")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
