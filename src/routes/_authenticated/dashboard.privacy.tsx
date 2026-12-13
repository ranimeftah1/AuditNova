import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileText, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount, exportMyData, getMyConsent } from "@/lib/privacy.functions";
import { dateLocale, tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/privacy")({
  head: () => ({
    meta: [{ title: tr("بياناتي وخصوصيتي — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const consentFn = useServerFn(getMyConsent);
  const exportFn = useServerFn(exportMyData);
  const deleteFn = useServerFn(deleteMyAccount);
  const consent = useQuery({ queryKey: ["my-consent"], queryFn: () => consentFn() });
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");

  const doExport = useMutation({
    mutationFn: () => exportFn(),
    onSuccess: (json) => {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auditnova-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(tr("تم تنزيل نسخة من بياناتك"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const doDelete = useMutation({
    mutationFn: () => deleteFn({ data: { confirmEmail } }),
    onSuccess: async () => {
      await supabase.auth.signOut();
      window.location.href = "/";
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const acceptedAt = consent.data?.acceptedAt
    ? new Date(consent.data.acceptedAt).toLocaleDateString(dateLocale(), {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <div>
        <h1 className="text-2xl font-bold">{tr("بياناتي وخصوصيتي")}</h1>
        <p className="mt-1 text-muted-foreground">
          {tr("معطياتك ملك لك: يمكنك تنزيل نسخة منها أو حذف حسابك في أي وقت.")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5 text-primary" />
            {tr("الموافقة على الشروط")}
          </CardTitle>
          <CardDescription>
            {consent.isLoading
              ? tr("جارٍ التحميل…")
              : acceptedAt
                ? tr("وافقت على شروط الاستخدام وسياسة الخصوصية يوم {{d}}.", { d: acceptedAt })
                : tr("لم تسجَّل موافقتك بعد.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/privacy" target="_blank">
              <FileText className="me-1.5 h-4 w-4" />
              {tr("سياسة الخصوصية")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/terms" target="_blank">
              <FileText className="me-1.5 h-4 w-4" />
              {tr("شروط الاستخدام")}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Download className="h-5 w-5 text-primary" />
            {tr("تنزيل نسخة من بياناتي")}
          </CardTitle>
          <CardDescription>
            {tr(
              "ملف JSON فيه ملفك الشخصي وكل ما أدخلته: المؤسسة، الفواتير، الأجور، التصريحات، المستندات المسجلة، الدروس والرسائل.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={() => doExport.mutate()} disabled={doExport.isPending}>
            {doExport.isPending ? (
              <Loader2 className="me-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Download className="me-1.5 h-4 w-4" />
            )}
            {tr("تنزيل بياناتي")}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg text-destructive">
            <Trash2 className="h-5 w-5" />
            {tr("حذف الحساب")}
          </CardTitle>
          <CardDescription>
            {tr(
              "يُحذف حسابك وكل ما يملكه نهائياً: المؤسسة، التصريحات، المستندات وملفاتها، الدروس. لا يمكن التراجع عن الحذف، لذا نزّل نسخة من بياناتك قبله.",
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => setOpen(true)}>
            <Trash2 className="me-1.5 h-4 w-4" />
            {tr("حذف حسابي")}
          </Button>
        </CardContent>
      </Card>

      <AlertDialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setConfirmEmail("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("حذف الحساب نهائياً؟")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("للتأكيد، اكتب البريد الإلكتروني لحسابك.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
            <Label htmlFor="confirm-email">{tr("البريد الإلكتروني")}</Label>
            <Input
              id="confirm-email"
              type="email"
              dir="ltr"
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              className="mt-1"
              autoComplete="off"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={!confirmEmail.includes("@") || doDelete.isPending}
              onClick={() => doDelete.mutate()}
            >
              {doDelete.isPending && <Loader2 className="me-1.5 h-4 w-4 animate-spin" />}
              {tr("حذف الحساب نهائياً")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
