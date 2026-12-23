import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KIND_LABELS } from "@/components/community/PostCard";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { createPost, POST_KINDS, type PostKind } from "@/lib/community.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export function PostComposer() {
  const qc = useQueryClient();
  const createFn = useTypedServerFn(createPost);
  const [kind, setKind] = useState<PostKind>("news");
  const [body, setBody] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const publish = useMutation({
    mutationFn: () => {
      const filled = options.map((o) => o.trim()).filter(Boolean);
      if (!body.trim()) throw new Error("اكتب نص المنشور أولاً");
      if (kind === "poll" && filled.length < 2) {
        throw new Error("اكتب خيارين على الأقل للاستطلاع");
      }
      return createFn({ kind, body, options: kind === "poll" ? filled : [] });
    },
    onSuccess: () => {
      toast.success(tr("نُشر في المجتمع"));
      setBody("");
      setOptions(["", ""]);
      setKind("news");
      qc.invalidateQueries({ queryKey: ["community-posts"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <form
      className="space-y-3 rounded-2xl border bg-card p-4"
      onSubmit={(e) => {
        e.preventDefault();
        publish.mutate();
      }}
    >
      <Label htmlFor="post-body" className="text-base font-bold">
        {tr("ماذا تريد أن تشارك؟")}
      </Label>
      <Textarea
        id="post-body"
        rows={3}
        value={body}
        maxLength={2000}
        onChange={(e) => setBody(e.target.value)}
        placeholder={
          kind === "poll"
            ? tr("مثال: ما أكثر شيء يأخذ وقتك في نهاية الشهر؟")
            : tr("مثال: نبحث عن مزرعة لتجربة نظام سقي")
        }
      />
      {kind === "poll" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o, i) => (
            <Input
              key={i}
              value={o}
              maxLength={120}
              aria-label={tr("الخيار {{v0}}", { v0: i + 1 })}
              placeholder={tr("الخيار {{v0}}", { v0: i + 1 })}
              onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))}
            />
          ))}
          {options.length < 4 && (
            <Button
              type="button"
              variant="ghost"
              className="justify-self-start"
              onClick={() => setOptions([...options, ""])}
            >
              <Plus className="me-1 h-4 w-4" /> {tr("أضف خياراً")}
            </Button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {POST_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                kind === k
                  ? "border-secondary bg-secondary text-secondary-foreground"
                  : "border-input hover:bg-muted/50",
              )}
            >
              {tr(KIND_LABELS[k])}
            </button>
          ))}
        </div>
        <Button type="submit" disabled={publish.isPending}>
          {tr("انشر")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {tr("يظهر منشورك باسمك لكل أعضاء المنصة. لا تنشر أرقام مؤسستك ولا معطيات أشخاص آخرين.")}
      </p>
    </form>
  );
}
