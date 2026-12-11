import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ClipboardCheck, Send, Download, Sparkles, Loader2, MessageSquareText } from "lucide-react";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listOpportunities } from "@/lib/opportunities.functions";
import {
  diligenceMemo,
  getDiligence,
  requestDdDocument,
  updateDdItem,
} from "@/lib/diligence.functions";
import { getDocumentLink } from "@/lib/documents.functions";
import {
  DD_SECTIONS,
  DD_STATUSES,
  DD_STATUS_LABELS,
  type DdStatus,
} from "@/lib/diligence-checklist";
import { formatDate } from "@/lib/admin-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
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
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/diligence")({
  head: () => ({
    meta: [{ title: tr("العناية الواجبة — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: DiligencePage,
});

const STATUS_STYLE: Record<DdStatus, string> = {
  todo: "border-muted-foreground/30 text-muted-foreground",
  requested: "border-blue-300 text-blue-700",
  received: "border-indigo-300 text-indigo-700",
  verified: "border-emerald-300 text-emerald-700",
  issue: "border-red-300 text-red-700",
  na: "border-muted-foreground/20 text-muted-foreground",
};

function DiligencePage() {
  const listFn = useTypedServerFn(listOpportunities);
  const opps = useQuery({ queryKey: ["opportunities", "all"], queryFn: () => listFn({}) });
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (selected || !opps.data?.length) return;
    const first = opps.data.find((o) => o.status === "due_diligence") ?? opps.data[0];
    setSelected(first.id);
  }, [opps.data, selected]);

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">{tr("العناية الواجبة")}</h1>
          <p className="text-sm text-muted-foreground">
            {tr(
              "قائمة فحص مكيّفة مع القانون الجزائري لكل فرصة: اطلب الوثائق من المؤسسة مباشرة، وتصلك في خزنتها مشاركة معك.",
            )}
          </p>
        </div>
      </div>

      {opps.error && (
        <p className="text-sm text-destructive">{tr((opps.error as Error).message)}</p>
      )}
      {!opps.isLoading && (opps.data ?? []).length === 0 && (
        <Card>
          <CardContent className="py-8 text-center space-y-3 text-sm text-muted-foreground">
            <p>
              {tr(
                "لا توجد فرص في قائمة متابعتك. أضف شركة من صفحة اكتشاف الشركات لبدء العناية الواجبة.",
              )}
            </p>
            <Button asChild size="sm" variant="outline">
              <Link to="/dashboard/discovery">{tr("اكتشاف الشركات")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {(opps.data ?? []).length > 0 && (
        <div className="grid lg:grid-cols-[260px_1fr] gap-4">
          <Card className="h-fit">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">{tr("الفرص")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 p-2">
              {(opps.data ?? []).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelected(o.id)}
                  className={`w-full text-start rounded-md px-3 py-2 text-sm transition-colors ${
                    selected === o.id ? "bg-accent text-accent-foreground" : "hover:bg-muted"
                  }`}
                >
                  <span className="block font-medium truncate">{o.company_name}</span>
                  <span className="block text-xs text-muted-foreground truncate">
                    {o.sector ?? "—"}
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
          {selected && <Checklist opportunityId={selected} />}
        </div>
      )}
    </div>
  );
}

type Item = {
  id: string;
  item_key: string;
  status: string;
  note: string | null;
  requested_at: string | null;
  document_id: string | null;
  documentTitle: string | null;
};

function Checklist({ opportunityId }: { opportunityId: string }) {
  const qc = useQueryClient();
  const getFn = useTypedServerFn(getDiligence);
  const updateFn = useTypedServerFn(updateDdItem);
  const requestFn = useTypedServerFn(requestDdDocument);
  const linkFn = useTypedServerFn(getDocumentLink);
  const memoFn = useTypedServerFn(diligenceMemo);
  const key = ["diligence", opportunityId];
  const { data, isLoading, error } = useQuery({
    queryKey: key,
    queryFn: () => getFn({ opportunityId }),
  });
  const [noteFor, setNoteFor] = useState<Item | null>(null);
  const [memo, setMemo] = useState<string | null>(null);
  useEffect(() => setMemo(null), [opportunityId]);

  const byKey = useMemo(() => new Map((data?.items ?? []).map((i) => [i.item_key, i])), [data]);
  const total = data?.items.length ?? 0;
  const done = (data?.items ?? []).filter(
    (i) => i.status === "verified" || i.status === "na",
  ).length;
  const issues = (data?.items ?? []).filter((i) => i.status === "issue").length;
  const waiting = (data?.items ?? []).filter((i) => i.status === "requested").length;

  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const update = useMutation({
    mutationFn: (v: { id: string; status: DdStatus; note: string | null }) => updateFn(v),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const request = useMutation({
    mutationFn: (id: string) => requestFn({ id }),
    onSuccess: () => {
      toast.success(tr("أُرسل الطلب إلى المؤسسة مع إشعار"));
      refresh();
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const download = useMutation({
    mutationFn: (id: string) => linkFn({ id }),
    onSuccess: (r) => window.open(r.url, "_blank", "noopener"),
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const writeMemo = useMutation({
    mutationFn: () => memoFn({ opportunityId }),
    onSuccess: (r) => setMemo(r.memo),
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">{tr("جارٍ التحميل…")}</p>;
  if (error) return <p className="text-sm text-destructive">{tr((error as Error).message)}</p>;
  if (!data) return null;

  return (
    <div className="space-y-3 min-w-0">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{data.opportunity.company_name}</h2>
              <p className="text-xs text-muted-foreground">
                {[data.opportunity.sector, data.opportunity.stage].filter(Boolean).join(" · ") ||
                  "—"}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => writeMemo.mutate()}
              disabled={writeMemo.isPending}
            >
              {writeMemo.isPending ? (
                <Loader2 className="h-4 w-4 me-1 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 me-1" />
              )}
              {tr("مذكرة المخاطر")}
            </Button>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>
                {tr("{{v0}} من {{v1}} بنداً مكتملاً · {{v2}} بانتظار المؤسسة · {{v3}} فيه ملاحظة", {
                  v0: done,
                  v1: total,
                  v2: waiting,
                  v3: issues,
                })}
              </span>
              <span>{total ? Math.round((done / total) * 100) : 0}%</span>
            </div>
            <Progress value={total ? (done / total) * 100 : 0} />
          </div>
          {!data.opportunity.canRequest && (
            <p className="text-xs text-amber-700">
              {tr(
                "هذه الفرصة أُضيفت يدوياً، فلا يمكن طلب الوثائق من المؤسسة عبر المنصة. الفرص المضافة من «اكتشاف الشركات» تسمح بذلك.",
              )}
            </p>
          )}
          {memo && (
            <div className="rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap leading-7">
              {memo}
            </div>
          )}
        </CardContent>
      </Card>

      {DD_SECTIONS.map((section) => (
        <Card key={section.key}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{section.title}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y p-0">
            {section.items.map((def) => {
              const item = byKey.get(def.key);
              if (!item) return null;
              const status = item.status as DdStatus;
              return (
                <div
                  key={def.key}
                  className="flex flex-col md:flex-row md:items-center gap-2 px-4 py-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{def.label}</p>
                    <p className="text-xs text-muted-foreground">{def.hint}</p>
                    {item.note && (
                      <p className="text-xs mt-1">{tr("ملاحظة: {{v0}}", { v0: item.note })}</p>
                    )}
                    {item.status === "requested" && item.requested_at && (
                      <p className="text-xs text-blue-700 mt-1">
                        {tr("طُلب في {{v0}}", { v0: formatDate(item.requested_at) })}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {item.document_id && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => download.mutate(item.document_id!)}
                        disabled={download.isPending}
                        title={item.documentTitle ?? undefined}
                      >
                        <Download className="h-3.5 w-3.5 me-1" /> {tr("الوثيقة")}
                      </Button>
                    )}
                    {data.opportunity.canRequest && (status === "todo" || status === "issue") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => request.mutate(item.id)}
                        disabled={request.isPending}
                      >
                        <Send className="h-3.5 w-3.5 me-1" /> {tr("طلب من المؤسسة")}
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={tr("ملاحظة")}
                      title={tr("ملاحظة")}
                      onClick={() => setNoteFor(item)}
                    >
                      <MessageSquareText className="h-4 w-4" />
                    </Button>
                    <Select
                      value={status}
                      onValueChange={(v) =>
                        update.mutate({ id: item.id, status: v as DdStatus, note: item.note })
                      }
                    >
                      <SelectTrigger className={`w-40 h-8 text-xs ${STATUS_STYLE[status]}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DD_STATUSES.map((s) => (
                          <SelectItem key={s} value={s} className="text-xs">
                            {DD_STATUS_LABELS[s]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ))}

      {noteFor && (
        <NoteDialog
          item={noteFor}
          onClose={() => setNoteFor(null)}
          onSave={(note) =>
            update.mutate(
              { id: noteFor.id, status: noteFor.status as DdStatus, note },
              { onSuccess: () => setNoteFor(null) },
            )
          }
        />
      )}
    </div>
  );
}

function NoteDialog({
  item,
  onClose,
  onSave,
}: {
  item: Item;
  onClose: () => void;
  onSave: (note: string | null) => void;
}) {
  const [note, setNote] = useState(item.note ?? "");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-start">{tr("ملاحظة على البند")}</DialogTitle>
        </DialogHeader>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={4}
          placeholder={tr("مثال: الميزانية لا تتطابق مع كشف البنك لشهر سبتمبر")}
        />
        <DialogFooter className="gap-2 sm:justify-start">
          <Button onClick={() => onSave(note.trim() || null)}>{tr("حفظ الملاحظة")}</Button>
          <Button variant="outline" onClick={onClose}>
            {tr("إلغاء")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
