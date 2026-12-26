import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, MessageSquareText, RotateCcw, Trash2 } from "lucide-react";
import { useSupervisors } from "@/components/student/SupervisorCard";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fmtDate } from "@/lib/format-time";
import {
  addMemoComment,
  deleteMemoComment,
  listMemoComments,
  setCommentResolved,
} from "@/lib/supervision.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";

export function useMemoComments(ownerId?: string) {
  const listFn = useTypedServerFn(listMemoComments);
  return useQuery({
    queryKey: ["memo-comments", ownerId ?? "me"],
    queryFn: () => listFn({ ownerId }),
  });
}

/** What the supervisor says about one part, and the answers. */
export function ChapterComments({ chapter, ownerId }: { chapter: string; ownerId?: string }) {
  const qc = useQueryClient();
  const { data } = useMemoComments(ownerId);
  const { supervised } = useSupervisors();
  const addFn = useTypedServerFn(addMemoComment);
  const resolveFn = useTypedServerFn(setCommentResolved);
  const deleteFn = useTypedServerFn(deleteMemoComment);
  const [body, setBody] = useState("");
  const [writing, setWriting] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["memo-comments", ownerId ?? "me"] });
  const failed = (e: Error) => toast.error(tr(e.message));

  const add = useMutation({
    mutationFn: () => addFn({ ownerId, chapter, body }),
    onSuccess: () => {
      setBody("");
      setWriting(false);
      return refresh();
    },
    onError: failed,
  });
  const resolve = useMutation({
    mutationFn: (c: { id: string; resolved: boolean }) => resolveFn(c),
    onSuccess: refresh,
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ id }),
    onSuccess: refresh,
    onError: failed,
  });

  const comments = (data ?? []).filter((c) => c.chapter === chapter);
  // Someone who works alone does not see an empty box on every page.
  if (!ownerId && !supervised && comments.length === 0) return null;
  const write = (
    <Button size="sm" variant="outline" onClick={() => setWriting(true)}>
      <MessageSquareText aria-hidden /> {ownerId ? tr("أضف ملاحظة") : tr("اكتب للمشرف")}
    </Button>
  );
  if (comments.length === 0 && !writing) return write;

  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5" aria-label={tr("الملاحظات")}>
      <h2 className="flex items-center gap-2 font-bold">
        <MessageSquareText className="h-4 w-4 text-primary" aria-hidden />
        {ownerId ? tr("ملاحظاتك على هذا الجزء") : tr("ملاحظات المشرف")}
      </h2>
      {comments.length > 0 && (
        <ul className="space-y-2">
          {comments.map((c) => (
            <li
              key={c.id}
              className={cn("rounded-xl bg-muted/60 p-3", c.resolved_at && "opacity-60")}
            >
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="font-semibold">
                  <bdi>{c.mine ? tr("أنت") : c.author}</bdi>
                </span>
                <time dateTime={c.created_at} className="text-xs text-muted-foreground">
                  {fmtDate(c.created_at)}
                </time>
              </p>
              <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm">
                {c.body}
              </p>
              <div className="mt-1 flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2"
                  onClick={() => resolve.mutate({ id: c.id, resolved: !c.resolved_at })}
                >
                  {c.resolved_at ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                  {c.resolved_at ? tr("أعد فتحها") : tr("عولجت")}
                </Button>
                {c.mine && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-destructive hover:text-destructive"
                    onClick={() => remove.mutate(c.id)}
                  >
                    <Trash2 aria-hidden /> {tr("حذف")}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {writing ? (
        <div className="space-y-2">
          <Textarea
            autoFocus
            aria-label={tr("اكتب ملاحظة")}
            placeholder={ownerId ? tr("ما الذي يجب تصحيحه أو توضيحه؟") : tr("رد على المشرف")}
            rows={3}
            maxLength={3000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={!body.trim() || add.isPending} onClick={() => add.mutate()}>
              {tr("أرسل الملاحظة")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setWriting(false)}>
              {tr("إلغاء")}
            </Button>
          </div>
        </div>
      ) : (
        write
      )}
    </section>
  );
}
