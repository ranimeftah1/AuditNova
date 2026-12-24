import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  deleteAnnouncement,
  listAnnouncements,
  type AnnouncementTag,
} from "@/lib/community.functions";
import { timeAgo } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

export const TAGS: Record<AnnouncementTag, { label: string; tone: string }> = {
  new: { label: "جديد", tone: "bg-sky-300 text-slate-950" },
  exclusive: { label: "حصري", tone: "bg-amber-300 text-slate-950" },
  update: { label: "تحديث", tone: "bg-slate-200 text-slate-950" },
};

function Tag({ tag, className }: { tag: AnnouncementTag; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-16 shrink-0 justify-center rounded-full px-3 py-0.5 text-sm font-bold",
        TAGS[tag].tone,
        className,
      )}
    >
      {tr(TAGS[tag].label)}
    </span>
  );
}

/** What the platform itself has to say: the latest large, the others one tap away. */
export function AnnouncementBand({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listAnnouncements);
  const removeFn = useTypedServerFn(deleteAnnouncement);
  const { data } = useQuery({ queryKey: ["announcements"], queryFn: () => listFn() });
  const [picked, setPicked] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id }),
    onSuccess: () => {
      toast.success(tr("حُذف الإعلان"));
      qc.invalidateQueries({ queryKey: ["announcements"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  if (!data?.length) return null;
  const lead = data.find((a) => a.id === picked) ?? data[0];

  return (
    <section
      aria-label={tr("إعلانات المنصة")}
      className="flex flex-wrap overflow-hidden rounded-2xl bg-secondary text-secondary-foreground"
    >
      <div className="flex min-w-0 grow-[3] basis-96 flex-col justify-center gap-3 p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <Tag tag={lead.tag} />
          <span className="text-sm opacity-80">
            {tr("من فريق AuditNova")}{" "}
            <time dateTime={lead.created_at}>{timeAgo(lead.created_at)}</time>
          </span>
          {isAdmin && (
            <Button
              variant="ghost"
              size="sm"
              className="ms-auto text-inherit hover:bg-white/10 hover:text-inherit"
              disabled={remove.isPending}
              onClick={() => remove.mutate(lead.id)}
            >
              <Trash2 className="me-1 h-4 w-4" /> {tr("احذف الإعلان")}
            </Button>
          )}
        </div>
        <h2 className="text-balance break-words text-2xl font-bold md:text-3xl">
          <bdi>{lead.title}</bdi>
        </h2>
        {lead.body && (
          <p
            dir="auto"
            className="max-w-2xl whitespace-pre-wrap break-words text-base leading-relaxed opacity-90"
          >
            {lead.body}
          </p>
        )}
      </div>
      {data.length > 1 && (
        <ul className="flex grow-[2] basis-72 flex-col justify-center gap-2 bg-white/5 p-3">
          {data.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={a.id === lead.id}
                onClick={() => setPicked(a.id)}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                  a.id === lead.id ? "bg-white/15" : "hover:bg-white/10",
                )}
              >
                <Tag tag={a.tag} className="text-xs" />
                <span className="min-w-0 break-words font-semibold">
                  <bdi>{a.title}</bdi>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
