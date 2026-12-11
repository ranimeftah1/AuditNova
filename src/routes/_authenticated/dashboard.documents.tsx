import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  FileText,
  Upload,
  Download,
  Share2,
  Trash2,
  Loader2,
  Inbox,
  X,
  FolderLock,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  DOCUMENT_CATEGORIES,
  deleteDocument,
  getDocumentLink,
  listMyDocuments,
  listSharedWithMe,
  registerDocument,
  searchShareTargets,
  shareDocument,
  unshareDocument,
  type DocumentCategory,
} from "@/lib/documents.functions";
import { answerDdRequest, listDdRequestsForMe } from "@/lib/diligence.functions";
import { formatBytes } from "@/lib/chat-attachments";
import { CATEGORY_LABELS } from "@/lib/document-labels";
import { formatDate, ACCOUNT_TYPE_LABELS } from "@/lib/admin-labels";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/documents")({
  head: () => ({
    meta: [{ title: tr("المستندات — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: DocumentsPage,
});

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,application/pdf,image/*";
const MAX_BYTES = 10 * 1024 * 1024;

function ExpiryBadge({ date }: { date: string | null }) {
  if (!date) return null;
  const days = Math.floor((new Date(date).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return <Badge variant="destructive">{tr("منتهية الصلاحية")}</Badge>;
  if (days <= 30)
    return (
      <Badge variant="outline" className="border-amber-400 text-amber-700">
        {tr("تنتهي خلال {{v0}} يوماً", { v0: days })}
      </Badge>
    );
  return (
    <span className="text-xs text-muted-foreground">
      {tr("صالحة حتى {{v0}}", { v0: formatDate(date) })}
    </span>
  );
}

function useDownload() {
  const linkFn = useTypedServerFn(getDocumentLink);
  return useMutation({
    mutationFn: (id: string) => linkFn({ id }),
    onSuccess: (r) => window.open(r.url, "_blank", "noopener"),
    onError: (e: Error) => toast.error(tr(e.message)),
  });
}

function DocumentsPage() {
  const requestsFn = useTypedServerFn(listDdRequestsForMe);
  const requests = useQuery({ queryKey: ["dd-requests-me"], queryFn: () => requestsFn() });
  const open = (requests.data ?? []).filter((r) => !r.answered).length;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <FolderLock className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">{tr("المستندات")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr("خزنة خاصة لوثائقك. أنت من يقرر مع من تشاركها، ويمكنك سحب المشاركة في أي وقت.")}
          </p>
        </div>
      </div>
      <Tabs defaultValue={open > 0 ? "requests" : "mine"} key={open > 0 ? "r" : "m"}>
        <TabsList>
          <TabsTrigger value="mine">{tr("مستنداتي")}</TabsTrigger>
          <TabsTrigger value="shared">{tr("مشاركة معي")}</TabsTrigger>
          <TabsTrigger value="requests">
            {tr("طلبات المستثمرين")}
            {open > 0 && <Badge className="ms-1.5 h-5 px-1.5">{open}</Badge>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="mine" className="mt-3">
          <MyDocuments />
        </TabsContent>
        <TabsContent value="shared" className="mt-3">
          <SharedWithMe />
        </TabsContent>
        <TabsContent value="requests" className="mt-3">
          <Requests rows={requests.data ?? []} loading={requests.isLoading} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MyDocuments() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listMyDocuments);
  const deleteFn = useTypedServerFn(deleteDocument);
  const { data, isLoading, error } = useQuery({
    queryKey: ["my-documents"],
    queryFn: () => listFn(),
  });
  const [uploading, setUploading] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [filter, setFilter] = useState<"all" | DocumentCategory>("all");
  const download = useDownload();

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ id }),
    onSuccess: () => {
      toast.success(tr("تم حذف المستند"));
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ["my-documents"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const rows = (data ?? []).filter((d) => filter === "all" || d.category === filter);
  const sharingDoc = (data ?? []).find((d) => d.id === sharing) ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
          <SelectTrigger className="sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tr("كل الأصناف")}</SelectItem>
            {DOCUMENT_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={() => setUploading(true)}>
          <Upload className="h-4 w-4 me-1" /> {tr("رفع مستند")}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}
      {isLoading && <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>}
      {!isLoading && (data ?? []).length === 0 && (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <FileText className="h-10 w-10 mx-auto text-muted-foreground" />
            <p className="font-medium">{tr("لا توجد مستندات بعد")}</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {tr(
                "ارفع السجل التجاري، بطاقة NIF، الميزانيات، شهادات CNAS… لتكون جاهزة عند طلب محاسبك أو مستثمر.",
              )}
            </p>
            <Button onClick={() => setUploading(true)}>
              <Upload className="h-4 w-4 me-1" /> {tr("رفع أول مستند")}
            </Button>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-2">
        {rows.map((d) => (
          <Card key={d.id}>
            <CardContent className="p-3 flex flex-col md:flex-row md:items-center gap-3">
              <FileText className="h-8 w-8 text-primary shrink-0 hidden md:block" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{d.title}</span>
                  <Badge variant="secondary">{CATEGORY_LABELS[d.category]}</Badge>
                  <ExpiryBadge date={d.expires_on} />
                </div>
                <p className="text-xs text-muted-foreground truncate" dir="ltr">
                  {d.file_name} · {formatBytes(d.size_bytes ?? 0)} · {formatDate(d.created_at)}
                </p>
                {d.shares.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {tr("مشارك مع: {{v0}}", { v0: d.shares.map((s) => s.name).join(tr("، ")) })}
                  </p>
                )}
              </div>
              <div className="flex gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => download.mutate(d.id)}
                  disabled={download.isPending}
                >
                  <Download className="h-4 w-4 me-1" /> {tr("تحميل")}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setSharing(d.id)}>
                  <Share2 className="h-4 w-4 me-1" /> {tr("مشاركة")}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={tr("حذف المستند")}
                  onClick={() => setDeleting({ id: d.id, title: d.title })}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {uploading && (
        <UploadDialog
          onClose={() => setUploading(false)}
          onDone={() => {
            setUploading(false);
            qc.invalidateQueries({ queryKey: ["my-documents"] });
          }}
        />
      )}
      {sharingDoc && <ShareDialog doc={sharingDoc} onClose={() => setSharing(null)} />}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-start">
              {tr("حذف «{{v0}}»؟", { v0: deleting?.title })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-start">
              {tr("يُحذف الملف نهائياً، ولن يتمكن من شاركته معهم من فتحه بعد الآن.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>{tr("إلغاء")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              {tr("حذف المستند")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function UploadDialog({
  onClose,
  onDone,
  defaultCategory = "legal",
  defaultTitle = "",
}: {
  onClose: () => void;
  onDone: (id: string) => void;
  defaultCategory?: DocumentCategory;
  defaultTitle?: string;
}) {
  const registerFn = useTypedServerFn(registerDocument);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory);
  const [expires, setExpires] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error(tr("اختر ملفاً أولاً"));
      if (file.size > MAX_BYTES) throw new Error(tr("حجم الملف يتجاوز 10 ميغابايت"));
      if (title.trim().length < 1) throw new Error(tr("اكتب عنوان المستند"));
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error(tr("انتهت الجلسة، أعد تسجيل الدخول"));
      const safe = file.name.replace(/[^\w.-]+/g, "_").slice(-80) || "file";
      const path = `${auth.user.id}/${crypto.randomUUID()}-${safe}`;
      const { error } = await supabase.storage
        .from("documents")
        .upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (error) throw new Error(error.message);
      const row = await registerFn({
        title: title.trim(),
        category,
        file_path: path,
        file_name: file.name.slice(0, 255),
        mime_type: file.type || null,
        size_bytes: file.size,
        expires_on: expires || null,
      });
      return row.id;
    },
    onSuccess: (id) => {
      toast.success(tr("تم رفع المستند"));
      onDone(id);
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-start">{tr("رفع مستند")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{tr("الملف *")}</Label>
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f);
                if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
              }}
            />
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-4 w-4 me-2" />
              {file
                ? `${file.name} (${formatBytes(file.size)})`
                : tr("اختيار ملف (PDF، صورة، Word، Excel حتى 10 م.ب)")}
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-title">{tr("العنوان *")}</Label>
            <Input
              id="doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={tr("مثال: مستخرج السجل التجاري 2026")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{tr("الصنف")}</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as DocumentCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="doc-exp">{tr("تاريخ انتهاء الصلاحية")}</Label>
              <Input
                id="doc-exp"
                type="date"
                value={expires}
                onChange={(e) => setExpires(e.target.value)}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {tr("تاريخ الصلاحية اختياري: نذكّرك قبل انتهاء شهادة CNAS أو الوضعية الجبائية مثلاً.")}
          </p>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => upload.mutate()} disabled={upload.isPending}>
            {upload.isPending && <Loader2 className="h-4 w-4 me-1 animate-spin" />}
            {tr("رفع المستند")}
          </Button>
          <Button variant="outline" onClick={onClose}>
            {tr("إلغاء")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ShareableDoc = { id: string; title: string; shares: { id: string; name: string }[] };

function ShareDialog({ doc, onClose }: { doc: ShareableDoc; onClose: () => void }) {
  const qc = useQueryClient();
  const searchFn = useTypedServerFn(searchShareTargets);
  const shareFn = useTypedServerFn(shareDocument);
  const unshareFn = useTypedServerFn(unshareDocument);
  const [q, setQ] = useState("");
  const results = useQuery({
    queryKey: ["share-search", q],
    queryFn: () => searchFn({ q }),
    enabled: q.trim().length >= 2,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["my-documents"] });
  const share = useMutation({
    mutationFn: (userId: string) => shareFn({ documentId: doc.id, userId }),
    onSuccess: () => {
      toast.success(tr("تمت المشاركة، ووصل إشعار للمستلم"));
      setQ("");
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const unshare = useMutation({
    mutationFn: (shareId: string) => unshareFn({ shareId }),
    onSuccess: () => {
      toast.success(tr("تم سحب المشاركة"));
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-start">
            {tr("مشاركة «{{v0}}»", { v0: doc.title })}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="share-q">{tr("ابحث عن مستخدم بالاسم")}</Label>
            <Input
              id="share-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr("اسم المحاسب أو المستثمر")}
            />
          </div>
          {q.trim().length >= 2 && (
            <div className="rounded-md border divide-y max-h-48 overflow-y-auto">
              {results.isLoading && (
                <p className="p-2 text-sm text-muted-foreground">{tr("جارٍ البحث…")}</p>
              )}
              {!results.isLoading && (results.data ?? []).length === 0 && (
                <p className="p-2 text-sm text-muted-foreground">
                  {tr("لا يوجد مستخدم بهذا الاسم")}
                </p>
              )}
              {(results.data ?? []).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  className="w-full flex items-center justify-between gap-2 p-2 text-sm hover:bg-muted text-start"
                  onClick={() => share.mutate(u.id)}
                  disabled={share.isPending}
                >
                  <span>
                    {`${u.first_name ?? ""} ${u.last_name ?? ""}`.trim() || "—"}
                    <span className="block text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABELS[u.account_type] ?? u.account_type}
                      {u.account_subtype ? ` · ${u.account_subtype}` : ""}
                    </span>
                  </span>
                  <span className="text-primary text-xs">{tr("مشاركة")}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <Label>{tr("مشارك حالياً مع")}</Label>
            {doc.shares.length === 0 && (
              <p className="text-sm text-muted-foreground">{tr("لا أحد بعد.")}</p>
            )}
            {doc.shares.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-md border px-2 py-1.5 text-sm"
              >
                {s.name}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => unshare.mutate(s.id)}
                  disabled={unshare.isPending}
                >
                  <X className="h-3.5 w-3.5 me-1" /> {tr("سحب المشاركة")}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SharedWithMe() {
  const listFn = useTypedServerFn(listSharedWithMe);
  const { data, isLoading, error } = useQuery({
    queryKey: ["shared-with-me"],
    queryFn: () => listFn(),
  });
  const download = useDownload();
  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-destructive">{tr((error as Error).message)}</p>}
      {isLoading && <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>}
      {!isLoading && (data ?? []).length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {tr("لم يشارك معك أحد مستنداً بعد. حين يشارك معك زبون أو مؤسسة وثيقة، تظهر هنا.")}
          </CardContent>
        </Card>
      )}
      {(data ?? []).map((d) => (
        <Card key={d.id}>
          <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{d.title}</span>
                <Badge variant="secondary">{CATEGORY_LABELS[d.category]}</Badge>
                <ExpiryBadge date={d.expires_on} />
              </div>
              <p className="text-xs text-muted-foreground">
                {tr("من {{v0}} · {{v1}}", { v0: d.ownerName, v1: formatDate(d.sharedAt) })}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => download.mutate(d.id)}
              disabled={download.isPending}
            >
              <Download className="h-4 w-4 me-1" /> {tr("تحميل")}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

type RequestRow = {
  id: string;
  label: string;
  hint: string;
  docCategory: DocumentCategory;
  status: string;
  statusLabel: string;
  requestedAt: string | null;
  investorName: string;
  answered: boolean;
};

function Requests({ rows, loading }: { rows: RequestRow[]; loading: boolean }) {
  const [answering, setAnswering] = useState<RequestRow | null>(null);
  return (
    <div className="space-y-2">
      {loading && <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>}
      {!loading && rows.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center space-y-2">
            <Inbox className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {tr(
                "لا توجد طلبات. حين يدرس مستثمر ملفك ويطلب وثيقة، يظهر الطلب هنا وتردّ عليه بضغطة.",
              )}
            </p>
          </CardContent>
        </Card>
      )}
      {rows.map((r) => (
        <Card key={r.id}>
          <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium">{tr(r.label)}</span>
                <Badge variant={r.answered ? "secondary" : "default"}>
                  {r.answered ? tr("تم الرد") : tr("بانتظار ردك")}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                {tr(r.investorName)} · {formatDate(r.requestedAt)} · {tr(r.hint)}
              </p>
            </div>
            <Button
              size="sm"
              variant={r.answered ? "outline" : "default"}
              onClick={() => setAnswering(r)}
            >
              {r.answered ? tr("إرسال وثيقة أخرى") : tr("الرد بوثيقة")}
            </Button>
          </CardContent>
        </Card>
      ))}
      {answering && <AnswerDialog request={answering} onClose={() => setAnswering(null)} />}
    </div>
  );
}

function AnswerDialog({ request, onClose }: { request: RequestRow; onClose: () => void }) {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listMyDocuments);
  const answerFn = useTypedServerFn(answerDdRequest);
  const docs = useQuery({ queryKey: ["my-documents"], queryFn: () => listFn() });
  const [picked, setPicked] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const sorted = useMemo(
    () =>
      [...(docs.data ?? [])].sort(
        (a, b) =>
          Number(b.category === request.docCategory) - Number(a.category === request.docCategory),
      ),
    [docs.data, request.docCategory],
  );
  const answer = useMutation({
    mutationFn: (documentId: string) => answerFn({ itemId: request.id, documentId }),
    onSuccess: () => {
      toast.success(tr("أُرسلت الوثيقة إلى المستثمر"));
      qc.invalidateQueries({ queryKey: ["dd-requests-me"] });
      qc.invalidateQueries({ queryKey: ["my-documents"] });
      onClose();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  if (uploading) {
    return (
      <UploadDialog
        defaultCategory={request.docCategory}
        defaultTitle={tr(request.label)}
        onClose={() => setUploading(false)}
        onDone={(id) => answer.mutate(id)}
      />
    );
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-start">
            {tr("الرد على طلب «{{v0}}»", { v0: tr(request.label) })}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {tr("تُشارَك الوثيقة المختارة مع {{v0}} فقط، ويمكنك سحب المشاركة لاحقاً من «مستنداتي».", {
            v0: request.investorName,
          })}
        </p>
        <div className="space-y-1.5">
          <Label>{tr("اختر من مستنداتك")}</Label>
          <Select value={picked} onValueChange={setPicked}>
            <SelectTrigger>
              <SelectValue
                placeholder={docs.isLoading ? tr("جارٍ التحميل…") : tr("اختر مستنداً")}
              />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.title} — {CATEGORY_LABELS[d.category]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button
            onClick={() => picked && answer.mutate(picked)}
            disabled={!picked || answer.isPending}
          >
            {tr("إرسال الوثيقة")}
          </Button>
          <Button variant="outline" onClick={() => setUploading(true)}>
            <Upload className="h-4 w-4 me-1" /> {tr("رفع وثيقة جديدة")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
