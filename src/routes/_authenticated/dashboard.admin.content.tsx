import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  adminDeleteLegalDoc,
  adminListLegalDocs,
  adminListListings,
  adminSaveLegalDoc,
  adminSetListingPublished,
} from "@/lib/admin.functions";
import { formatDate } from "@/lib/admin-labels";
import { friendlyFormError, missingFields } from "@/lib/form-errors";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export const Route = createFileRoute("/_authenticated/dashboard/admin/content")({
  component: AdminContent,
});

function AdminContent() {
  return (
    <Tabs defaultValue="legal" dir="rtl">
      <TabsList>
        <TabsTrigger value="legal">المكتبة القانونية</TabsTrigger>
        <TabsTrigger value="listings">عروض الشركات</TabsTrigger>
      </TabsList>
      <TabsContent value="legal" className="mt-3">
        <LegalDocs />
      </TabsContent>
      <TabsContent value="listings" className="mt-3">
        <Listings />
      </TabsContent>
    </Tabs>
  );
}

function Listings() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(adminListListings);
  const publishFn = useTypedServerFn(adminSetListingPublished);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-listings"],
    queryFn: () => listFn(),
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; published: boolean }) => publishFn(v),
    onSuccess: (_, v) => {
      toast.success(v.published ? "تم نشر العرض" : "تم إخفاء العرض");
      qc.invalidateQueries({ queryKey: ["admin-listings"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        عروض الشركات الباحثة عن استثمار. العرض المنشور يراه المستثمرون في صفحة اكتشاف الشركات.
      </p>
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">الشركة</TableHead>
                <TableHead className="text-right">القطاع</TableHead>
                <TableHead className="text-right">المرحلة</TableHead>
                <TableHead className="text-right">التاريخ</TableHead>
                <TableHead className="text-right">منشور</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    جارٍ التحميل…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && (data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    لا توجد عروض بعد
                  </TableCell>
                </TableRow>
              )}
              {(data ?? []).map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="font-medium">{l.company_name}</TableCell>
                  <TableCell>{l.sector ?? "—"}</TableCell>
                  <TableCell>{l.stage ?? "—"}</TableCell>
                  <TableCell className="text-sm">{formatDate(l.created_at)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={l.is_published}
                      disabled={toggle.isPending}
                      onCheckedChange={(published) => toggle.mutate({ id: l.id, published })}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

type Doc = {
  id?: string;
  title: string;
  category: string;
  year: number | null;
  content: string;
  keywords: string[] | null;
  is_published: boolean;
};

const EMPTY_DOC: Doc = {
  title: "",
  category: "",
  year: null,
  content: "",
  keywords: [],
  is_published: true,
};

const DOC_LABELS = {
  title: "العنوان",
  category: "التصنيف",
  year: "السنة",
  content: "النص",
  keywords: "الكلمات المفتاحية",
};

function LegalDocs() {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(adminListLegalDocs);
  const saveFn = useTypedServerFn(adminSaveLegalDoc);
  const deleteFn = useTypedServerFn(adminDeleteLegalDoc);
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-legal-docs"],
    queryFn: () => listFn(),
  });
  const [editing, setEditing] = useState<Doc | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-legal-docs"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
  };

  const togglePublish = useMutation({
    mutationFn: (d: Doc) => saveFn({ ...toInput(d), is_published: !d.is_published }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(friendlyFormError(e, DOC_LABELS)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ id }),
    onSuccess: () => {
      toast.success("تم حذف الوثيقة");
      setDeleting(null);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          النصوص الجبائية والقانونية في صفحة المكتبة القانونية، ويستعملها المساعد الذكي في أجوبته.
        </p>
        <Button size="sm" onClick={() => setEditing(EMPTY_DOC)}>
          <Plus className="h-4 w-4 ml-1" /> وثيقة جديدة
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-right">العنوان</TableHead>
                <TableHead className="text-right">التصنيف</TableHead>
                <TableHead className="text-right">السنة</TableHead>
                <TableHead className="text-right">منشورة</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    جارٍ التحميل…
                  </TableCell>
                </TableRow>
              )}
              {!isLoading && (data ?? []).length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    المكتبة فارغة. أضف أول وثيقة.
                  </TableCell>
                </TableRow>
              )}
              {(data ?? []).map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.title}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{d.category}</Badge>
                  </TableCell>
                  <TableCell>{d.year ?? "—"}</TableCell>
                  <TableCell>
                    <Switch
                      checked={d.is_published}
                      disabled={togglePublish.isPending}
                      onCheckedChange={() => togglePublish.mutate(d)}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setEditing(d)}
                      aria-label="تعديل"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setDeleting({ id: d.id, title: d.title })}
                      aria-label="حذف"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {editing && (
        <DocDialog
          doc={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-right">حذف «{deleting?.title}»؟</AlertDialogTitle>
            <AlertDialogDescription className="text-right">
              تُحذف الوثيقة نهائياً من المكتبة القانونية ولا يمكن استرجاعها. لإخفائها فقط، أوقف
              «منشورة».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              حذف الوثيقة
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function toInput(d: Doc) {
  return {
    id: d.id,
    title: d.title,
    category: d.category,
    year: d.year,
    content: d.content,
    keywords: d.keywords ?? [],
    is_published: d.is_published,
  };
}

function DocDialog({
  doc,
  onClose,
  onSaved,
}: {
  doc: Doc;
  onClose: () => void;
  onSaved: () => void;
}) {
  const saveFn = useTypedServerFn(adminSaveLegalDoc);
  const [title, setTitle] = useState(doc.title);
  const [category, setCategory] = useState(doc.category);
  const [year, setYear] = useState(doc.year ? String(doc.year) : "");
  const [content, setContent] = useState(doc.content);
  const [keywords, setKeywords] = useState((doc.keywords ?? []).join("، "));
  const [published, setPublished] = useState(doc.is_published);

  const save = useMutation({
    mutationFn: async () => {
      const problem = missingFields([
        { label: DOC_LABELS.title, value: title, min: 3 },
        { label: DOC_LABELS.category, value: category, min: 2 },
        { label: DOC_LABELS.content, value: content, min: 10 },
      ]);
      if (problem) throw new Error(problem);
      return saveFn({
        id: doc.id,
        title,
        category,
        year: year ? Number(year) : null,
        content,
        keywords: keywords
          .split(/[,،\n]/)
          .map((k) => k.trim())
          .filter(Boolean),
        is_published: published,
      });
    },
    onSuccess: () => {
      toast.success("تم حفظ الوثيقة");
      onSaved();
    },
    onError: (e: Error) => toast.error(friendlyFormError(e, DOC_LABELS)),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="text-right">{doc.id ? "تعديل وثيقة" : "وثيقة جديدة"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>العنوان *</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>التصنيف *</Label>
              <Input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="مثال: TVA"
              />
            </div>
            <div className="space-y-1.5">
              <Label>السنة</Label>
              <Input
                type="number"
                inputMode="numeric"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>النص *</Label>
            <Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={10} />
          </div>
          <div className="space-y-1.5">
            <Label>الكلمات المفتاحية</Label>
            <Input
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="مفصولة بفاصلة: ضريبة، فاتورة، G50"
            />
            <p className="text-xs text-muted-foreground">تساعد المساعد الذكي على إيجاد الوثيقة.</p>
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="doc-published">منشورة (تظهر للمستخدمين)</Label>
            <Switch id="doc-published" checked={published} onCheckedChange={setPublished} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            حفظ الوثيقة
          </Button>
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
