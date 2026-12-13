import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, Check, FolderOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listMyClientFiles, respondToInvitation } from "@/lib/client-access.functions";
import { setActingClient, useActingClient } from "@/lib/acting-client";
import { tr } from "@/lib/tr";

/**
 * For accountants: invitations from companies on the platform, and the
 * companies whose file they can open (G50, payroll, invoices, SCF).
 */
export function ClientFilesPanel() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const acting = useActingClient();
  const listFn = useTypedServerFn(listMyClientFiles);
  const respondFn = useTypedServerFn(respondToInvitation);
  const files = useQuery({ queryKey: ["client-files"], queryFn: () => listFn() });

  const respond = useMutation({
    mutationFn: (v: { id: string; accept: boolean }) => respondFn(v),
    onSuccess: (_r, v) => {
      toast.success(v.accept ? tr("قبلت الدعوة: يمكنك فتح ملف المؤسسة") : tr("رفضت الدعوة"));
      qc.invalidateQueries({ queryKey: ["client-files"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const rows = files.data ?? [];
  const invites = rows.filter((r) => r.status === "pending");
  const active = rows.filter((r) => r.status === "active");

  const open = (id: string, name: string) => {
    setActingClient({ id, name });
    navigate({ to: "/dashboard/g50" });
  };

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Building2 className="h-5 w-5 text-primary" />
          {tr("ملفات المؤسسات على المنصة")}
        </CardTitle>
        <CardDescription>
          {tr(
            "المؤسسات التي منحتك الصلاحية: افتح ملفها لتحضّر G50 والأجور والفواتير والقيود، ثم أرسل التصريح لموافقتها.",
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {invites.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3"
          >
            <div>
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">{tr("تدعوك لمتابعة ملفها")}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => respond.mutate({ id: r.id, accept: true })}>
                <Check className="me-1 h-4 w-4" />
                {tr("قبول")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => respond.mutate({ id: r.id, accept: false })}
              >
                <X className="me-1 h-4 w-4" />
                {tr("رفض")}
              </Button>
            </div>
          </div>
        ))}

        {active.map((r) => (
          <div
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
          >
            <div className="flex items-center gap-2">
              <p className="font-medium">{r.name}</p>
              {acting?.id === r.enterprise_id && <Badge>{tr("مفتوح الآن")}</Badge>}
            </div>
            <Button size="sm" variant="outline" onClick={() => open(r.enterprise_id, r.name)}>
              <FolderOpen className="me-1 h-4 w-4" />
              {tr("فتح الملف")}
            </Button>
          </div>
        ))}

        {!files.isLoading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {tr(
              "لا توجد مؤسسة مرتبطة بك بعد. حين تدعوك مؤسسة من صفحة «محاسبي» ببريدك، تظهر دعوتها هنا.",
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
