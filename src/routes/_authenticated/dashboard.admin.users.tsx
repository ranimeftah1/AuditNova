import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Search, Pencil, Send } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  adminBroadcast,
  adminListUsers,
  adminUpdateUser,
  type AdminUser,
} from "@/lib/admin.functions";
import {
  ACCOUNT_TYPE_LABELS,
  PLAN_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  SUBTYPES,
  formatDate,
  label,
} from "@/lib/admin-labels";
import { friendlyFormError } from "@/lib/form-errors";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import i18n from "@/lib/i18n";
import { tr, trDeep } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/admin/users")({
  component: AdminUsers,
});

type AccountType = AdminUser["account_type"];
type Plan = NonNullable<AdminUser["subscription"]>["plan"];
type Status = NonNullable<AdminUser["subscription"]>["status"];

const LABELS = trDeep({
  account_type: "نوع الحساب",
  account_subtype: "الصفة",
  title: "عنوان الإشعار",
  body: "نص الإشعار",
  link: "الرابط",
});

function fullName(u: AdminUser) {
  return `${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || "—";
}

const kindName = (subtype: string) =>
  i18n.t(`accounts.subtypes.${subtype}`, { defaultValue: subtype });

function toDateInput(iso: string | null) {
  return iso ? iso.slice(0, 10) : "";
}

function fromDateInput(value: string) {
  return value ? `${value}T23:59:59Z` : null;
}

function AdminUsers() {
  const listFn = useTypedServerFn(adminListUsers);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => listFn(),
  });
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("all");
  const [editing, setEditing] = useState<AdminUser | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (data ?? []).filter((u) => {
      if (type !== "all" && u.account_type !== type) return false;
      if (!needle) return true;
      return [u.email, u.first_name, u.last_name, u.phone]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(needle));
    });
  }, [data, q, type]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr("بحث بالاسم أو البريد أو الهاتف")}
            className="ps-9"
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("كل أنواع الحسابات")}</SelectItem>
            {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>
                {v}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-start">{tr("المستخدم")}</TableHead>
                <TableHead className="text-start">{tr("نوع الحساب")}</TableHead>
                <TableHead className="text-start">{tr("الأدوار")}</TableHead>
                <TableHead className="text-start">{tr("الاشتراك")}</TableHead>
                <TableHead className="text-start">{tr("التسجيل")}</TableHead>
                <TableHead className="text-start">{tr("آخر دخول")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {tr("جارٍ التحميل…")}
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    {tr("لا يوجد مستخدمون مطابقون")}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="font-medium">{fullName(u)}</div>
                    <div className="text-xs text-muted-foreground" dir="ltr">
                      {u.email ?? "—"}
                    </div>
                    {!u.email_confirmed && (
                      <Badge variant="outline" className="mt-1 text-[10px]">
                        {tr("البريد غير مؤكد")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <div>{label(ACCOUNT_TYPE_LABELS, u.account_type)}</div>
                    <div className="text-xs text-muted-foreground">
                      {u.account_subtype ? kindName(u.account_subtype) : "—"}
                    </div>
                  </TableCell>
                  <TableCell className="space-x-1 space-x-reverse">
                    {u.roles.length === 0 && <span className="text-muted-foreground">—</span>}
                    {u.roles.map((r) => (
                      <Badge key={r} variant={r === "admin" ? "default" : "secondary"}>
                        {label(ROLE_LABELS, r)}
                      </Badge>
                    ))}
                  </TableCell>
                  <TableCell>
                    {u.subscription ? (
                      <>
                        <div>{label(PLAN_LABELS, u.subscription.plan)}</div>
                        <div className="text-xs text-muted-foreground">
                          {label(STATUS_LABELS, u.subscription.status)}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{formatDate(u.created_at)}</TableCell>
                  <TableCell className="text-sm">{formatDate(u.last_sign_in_at)}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="outline" onClick={() => setEditing(u)}>
                      <Pencil className="h-3.5 w-3.5 me-1" /> {tr("إدارة")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">{tr("{{v0}} مستخدم", { v0: rows.length })}</p>

      {editing && <UserDialog user={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function UserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const qc = useQueryClient();
  const updateFn = useTypedServerFn(adminUpdateUser);
  const notifyFn = useTypedServerFn(adminBroadcast);

  const [accountType, setAccountType] = useState<AccountType>(user.account_type);
  const [subtype, setSubtype] = useState<string>(user.account_subtype ?? "");
  const [isAdmin, setIsAdmin] = useState(user.roles.includes("admin"));
  const [isInstructor, setIsInstructor] = useState(user.roles.includes("instructor"));
  const [plan, setPlan] = useState<Plan>(user.subscription?.plan ?? "free");
  const [status, setStatus] = useState<Status>(user.subscription?.status ?? "trialing");
  const [periodEnd, setPeriodEnd] = useState(
    toDateInput(user.subscription?.current_period_end ?? null),
  );
  const [trialEnd, setTrialEnd] = useState(toDateInput(user.subscription?.trial_ends_at ?? null));
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");

  const save = useMutation({
    mutationFn: () =>
      updateFn({
        userId: user.id,
        account_type: accountType,
        account_subtype: subtype || null,
        roles: { admin: isAdmin, instructor: isInstructor },
        subscription: {
          plan,
          status,
          current_period_end: fromDateInput(periodEnd),
          trial_ends_at: fromDateInput(trialEnd),
        },
      }),
    onSuccess: () => {
      toast.success(tr("تم حفظ التعديلات"));
      qc.invalidateQueries({ queryKey: ["admin-users"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
      onClose();
    },
    onError: (e: Error) => toast.error(friendlyFormError(e, LABELS)),
  });

  const notify = useMutation({
    mutationFn: () =>
      notifyFn({
        title: noteTitle,
        body: noteBody || undefined,
        type: "info",
        audience: { userId: user.id },
      }),
    onSuccess: () => {
      toast.success(tr("تم إرسال الإشعار"));
      setNoteTitle("");
      setNoteBody("");
    },
    onError: (e: Error) => toast.error(friendlyFormError(e, LABELS)),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-start">
            {fullName(user)}
            <span className="block text-xs font-normal text-muted-foreground mt-1" dir="ltr">
              {user.email}
            </span>
          </DialogTitle>
        </DialogHeader>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{tr("الحساب")}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{tr("نوع الحساب")}</Label>
              <Select
                value={accountType}
                onValueChange={(v) => {
                  setAccountType(v as AccountType);
                  setSubtype("");
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{tr("الصفة")}</Label>
              <Select
                value={subtype || "none"}
                onValueChange={(v) => setSubtype(v === "none" ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {(SUBTYPES[accountType] ?? []).map((s) => (
                    <SelectItem key={s} value={s}>
                      {kindName(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <section className="space-y-3 border-t pt-3">
          <h3 className="text-sm font-semibold">{tr("الأدوار")}</h3>
          <div className="flex items-center justify-between">
            <Label htmlFor="role-admin">{tr("أدمين (يرى لوحة الأدمين ويتحكم في المنصة)")}</Label>
            <Switch id="role-admin" checked={isAdmin} onCheckedChange={setIsAdmin} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="role-instructor">{tr("أستاذ (ينشر الدورات)")}</Label>
            <Switch id="role-instructor" checked={isInstructor} onCheckedChange={setIsInstructor} />
          </div>
        </section>

        <section className="space-y-3 border-t pt-3">
          <h3 className="text-sm font-semibold">{tr("الاشتراك")}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{tr("الخطة")}</Label>
              <Select value={plan} onValueChange={(v) => setPlan(v as Plan)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(PLAN_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{tr("الحالة")}</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as Status)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{tr("نهاية الفترة التجريبية")}</Label>
              <Input type="date" value={trialEnd} onChange={(e) => setTrialEnd(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{tr("نهاية الاشتراك المدفوع")}</Label>
              <Input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
            </div>
          </div>
        </section>

        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {tr("حفظ التعديلات")}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {tr("إلغاء")}
          </Button>
        </DialogFooter>

        <section className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-semibold">{tr("إرسال إشعار لهذا المستخدم")}</h3>
          <Input
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder={tr("العنوان")}
          />
          <Textarea
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder={tr("النص (اختياري)")}
            rows={2}
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => notify.mutate()}
            disabled={notify.isPending || noteTitle.trim().length < 3}
          >
            <Send className="h-3.5 w-3.5 me-1" /> {tr("إرسال")}
          </Button>
        </section>
      </DialogContent>
    </Dialog>
  );
}
