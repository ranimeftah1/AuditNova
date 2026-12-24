import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { DoorOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { RoomTile } from "@/components/rooms/RoomTile";
import { NewRoomDialog } from "@/components/rooms/NewRoomDialog";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { listRooms, respondToRoom, tickRoomDecision } from "@/lib/rooms.functions";
import type { RoomKind } from "@/lib/rooms-rules";
import { getAccount } from "@/lib/session";
import { fmtDate, fmtMonth, joinFacts } from "@/lib/format-time";
import { uuidParam } from "@/lib/search-params";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/rooms/")({
  validateSearch: (search: Record<string, unknown>): { topic?: string; with?: string } => ({
    topic: typeof search.topic === "string" ? search.topic.slice(0, 120) : undefined,
    with: uuidParam(search.with),
  }),
  head: () => ({
    meta: [{ title: tr("الغرف — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: RoomsPage,
});

function RoomsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listFn = useTypedServerFn(listRooms);
  const respondFn = useTypedServerFn(respondToRoom);
  const tickFn = useTypedServerFn(tickRoomDecision);
  const { data: account } = useQuery({ queryKey: ["my-account"], queryFn: () => getAccount() });
  const { data, isLoading, error } = useQuery({
    queryKey: ["rooms"],
    queryFn: () => listFn(),
    refetchInterval: 20_000,
  });

  const [dialog, setDialog] = useState<{ open: boolean; kind: RoomKind }>({
    open: false,
    kind: "meeting",
  });
  const fromPost = Boolean(search.topic || search.with);
  useEffect(() => {
    if (fromPost) setDialog({ open: true, kind: "meeting" });
  }, [fromPost]);

  const respond = useMutation({
    mutationFn: (v: { roomId: string; join: boolean }) => respondFn(v),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ["rooms"] });
      if (v.join) navigate({ to: "/dashboard/rooms/$roomId", params: { roomId: v.roomId } });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const tick = useMutation({
    mutationFn: (id: string) => tickFn({ id, done: true }),
    onSuccess: () => {
      toast.success(tr("أُنجزت المهمة"));
      qc.invalidateQueries({ queryKey: ["rooms"] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  const open = data?.open ?? [];
  const start = (kind: RoomKind) => setDialog({ open: true, kind });

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-4 md:p-6">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <DoorOpen className="h-7 w-7 text-primary" /> {tr("الغرف")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {tr("مكتب أو اجتماع حول نفس الملف، بالدعوة فقط.")}
        </p>
      </header>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {tr((error as Error).message)}
        </p>
      )}

      {isLoading ? (
        <Skeleton className="h-72 w-full rounded-2xl" />
      ) : (
        <section
          aria-label={tr("مخطط الغرف المفتوحة")}
          className="space-y-2 overflow-hidden rounded-2xl bg-secondary p-2"
        >
          <div className="flex flex-wrap gap-2">
            {open.map((r) => (
              <RoomTile
                key={r.id}
                room={r}
                busy={respond.isPending}
                onRespond={(join) => respond.mutate({ roomId: r.id, join })}
              />
            ))}
            {open.length < 2 &&
              (
                [
                  ["meeting", tr("قاعة اجتماع"), tr("حتى 8 أشخاص حول تصريح أو موضوع.")],
                  ["office", tr("مكتب"), tr("حديث خاص بين شخصين أو ثلاثة.")],
                ] as const
              )
                .slice(open.length)
                .map(([kind, name, hint]) => (
                  <div
                    key={kind}
                    className={`flex min-h-56 flex-col items-center justify-center gap-2 bg-card p-6 text-center ${kind === "meeting" ? "grow-[4] basis-80" : "grow-[2] basis-60"}`}
                  >
                    <h2 className="text-lg font-bold">{name}</h2>
                    <p className="text-sm text-muted-foreground">{hint}</p>
                    <Button variant="outline" className="mt-2" onClick={() => start(kind)}>
                      {kind === "meeting" ? tr("افتح اجتماعاً") : tr("افتح مكتباً")}
                    </Button>
                  </div>
                ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-accent px-4 py-3 text-accent-foreground">
            <span className="text-sm font-semibold">
              {open.length
                ? tr("الغرف المفتوحة لك: {{v0}}", { v0: open.length })
                : tr("لا توجد غرفة مفتوحة الآن.")}
            </span>
            <Button onClick={() => start("meeting")}>
              <Plus className="me-1 h-4 w-4" /> {tr("افتح غرفة")}
            </Button>
          </div>
        </section>
      )}

      {(data?.tasks.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">{tr("مهامك من الجلسات")}</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {data!.tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-3 p-4">
                <Checkbox
                  id={`task-${t.id}`}
                  className="mt-1"
                  disabled={tick.isPending}
                  onCheckedChange={() => tick.mutate(t.id)}
                />
                <label htmlFor={`task-${t.id}`} className="min-w-0 flex-1 cursor-pointer">
                  <span className="block font-medium">
                    <bdi>{t.body}</bdi>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t.due_date
                      ? tr("من «{{v0}}»، قبل {{v1}}", { v0: t.room, v1: fmtDate(t.due_date) })
                      : tr("من «{{v0}}»", { v0: t.room })}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(data?.closed.length ?? 0) > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">{tr("محاضر الجلسات السابقة")}</h2>
          <ul className="divide-y rounded-xl border bg-card">
            {data!.closed.map((r) => (
              <li key={r.id}>
                <Link
                  to="/dashboard/rooms/$roomId"
                  params={{ roomId: r.id }}
                  className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      <bdi>{r.title}</bdi>
                    </span>
                    {r.file && (
                      <span className="text-sm text-muted-foreground">
                        {joinFacts([r.file.company, fmtMonth(r.file.year, r.file.month)])}
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {r.closed_at ? fmtDate(r.closed_at) : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <NewRoomDialog
        open={dialog.open}
        kind={dialog.kind}
        topic={search.topic}
        include={search.with}
        accountType={account?.profile?.account_type ?? "enterprise"}
        onOpenChange={(o) => {
          setDialog((d) => ({ ...d, open: o }));
          if (!o && fromPost) navigate({ to: "/dashboard/rooms", search: {}, replace: true });
        }}
      />
    </div>
  );
}
