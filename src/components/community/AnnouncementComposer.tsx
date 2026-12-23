import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TAGS } from "@/components/community/AnnouncementBand";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  ANNOUNCEMENT_TAGS,
  publishAnnouncement,
  type AnnouncementTag,
} from "@/lib/community.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** Administrators only: speaks in the platform's name to every member. */
export function AnnouncementComposer() {
  const qc = useQueryClient();
  const publishFn = useTypedServerFn(publishAnnouncement);
  const [open, setOpen] = useState(false);
  const [tag, setTag] = useState<AnnouncementTag>("new");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [notify, setNotify] = useState(true);
  const publish = useMutation({
    mutationFn: () => {
      if (title.trim().length < 3) throw new Error("اكتب عنوان الإعلان");
      return publishFn({ tag, title, body, notify });
    },
    onSuccess: ({ sent }) => {
      toast.success(
        sent
          ? tr("نُشر الإعلان ووصل إشعاره إلى الأعضاء: {{v0}}", { v0: sent })
          : tr("نُشر الإعلان في أعلى الصفحة"),
      );
      setTitle("");
      setBody("");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["announcements"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Megaphone className="me-1 h-4 w-4" /> {tr("إعلان باسم المنصة")}
      </Button>
    );
  }
  return (
    <form
      className="w-full space-y-4 rounded-2xl border-2 border-primary bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        publish.mutate();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{tr("إعلان باسم المنصة")}</h2>
        <div className="flex gap-2">
          {ANNOUNCEMENT_TAGS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tag === t}
              onClick={() => setTag(t)}
              className={cn(
                "min-h-10 rounded-full border px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                tag === t
                  ? "border-secondary bg-secondary text-secondary-foreground"
                  : "border-input hover:bg-muted/50",
              )}
            >
              {tr(TAGS[t].label)}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ann-title">{tr("العنوان")}</Label>
        <Input
          id="ann-title"
          value={title}
          maxLength={160}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ann-body">{tr("النص")}</Label>
        <Textarea
          id="ann-body"
          rows={3}
          value={body}
          maxLength={2000}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="ann-notify"
            checked={notify}
            onCheckedChange={(v) => setNotify(v === true)}
          />
          <Label htmlFor="ann-notify">{tr("أرسل إشعاراً إلى كل الأعضاء أيضاً")}</Label>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            {tr("إلغاء")}
          </Button>
          <Button type="submit" disabled={publish.isPending}>
            {tr("انشر الإعلان")}
          </Button>
        </div>
      </div>
    </form>
  );
}
