import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { adminBroadcast } from "@/lib/admin.functions";
import { ACCOUNT_TYPE_LABELS } from "@/lib/admin-labels";
import { friendlyFormError, missingFields } from "@/lib/form-errors";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/notifications")({
  component: AdminNotifications,
});

type Audience = "all" | "enterprise" | "professional" | "academic" | "investor";
type Kind = "info" | "success" | "warning" | "error";

const KIND_LABELS: Record<Kind, string> = trDeep({
  info: "معلومة",
  success: "خبر سار",
  warning: "تنبيه",
  error: "مشكلة",
});

const LABELS = trDeep({ title: "العنوان", body: "النص", link: "الرابط" });

function AdminNotifications() {
  const qc = useQueryClient();
  const sendFn = useTypedServerFn(adminBroadcast);
  const [audience, setAudience] = useState<Audience>("all");
  const [kind, setKind] = useState<Kind>("info");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");

  const send = useMutation({
    mutationFn: async () => {
      const problem = missingFields([{ label: LABELS.title, value: title, min: 3 }]);
      if (problem) throw new Error(problem);
      const cleanLink = link.trim();
      if (cleanLink && !cleanLink.startsWith("/") && !cleanLink.startsWith("https://")) {
        throw new Error(tr("الرابط يجب أن يبدأ بـ / (صفحة في المنصة) أو بـ https://"));
      }
      return sendFn({
        title,
        body: body || undefined,
        link: cleanLink || undefined,
        type: kind,
        audience,
      });
    },
    onSuccess: (res) => {
      toast.success(tr("تم إرسال الإشعار إلى {{v0}} مستخدم", { v0: res.sent }));
      setTitle("");
      setBody("");
      setLink("");
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e: Error) => toast.error(friendlyFormError(e, LABELS)),
  });

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Megaphone className="h-5 w-5 text-primary" /> {tr("إرسال إشعار جماعي")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {tr(
            "يظهر الإشعار في صفحة الإشعارات عند كل مستخدم من الفئة المختارة. لإرسال إشعار لشخص واحد، افتح «المستخدمون» ثم «إدارة».",
          )}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{tr("المستلمون")}</Label>
            <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("كل المستخدمين")}</SelectItem>
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {tr("حسابات {{v0}}", { v0: v })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{tr("النوع")}</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(KIND_LABELS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="n-title">{tr("العنوان *")}</Label>
          <Input id="n-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="n-body">{tr("النص")}</Label>
          <Textarea id="n-body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="n-link">{tr("رابط (اختياري)")}</Label>
          <Input
            id="n-link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="/dashboard/courses"
            dir="ltr"
          />
          <p className="text-xs text-muted-foreground">
            {tr(
              "يفتح عند الضغط على الإشعار. صفحة في المنصة تبدأ بـ / ، وموقع خارجي يبدأ بـ https://",
            )}
          </p>
        </div>
        <Button onClick={() => send.mutate()} disabled={send.isPending}>
          {send.isPending ? tr("جارٍ الإرسال…") : tr("إرسال الإشعار")}
        </Button>
      </CardContent>
    </Card>
  );
}
