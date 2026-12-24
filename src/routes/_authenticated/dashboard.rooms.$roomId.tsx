import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, AudioLines, LogOut, MicOff, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PersonAvatar } from "@/components/PersonAvatar";
import { ChatPanel } from "@/components/rooms/ChatPanel";
import { DecisionsPanel } from "@/components/rooms/DecisionsPanel";
import { InvitePicker } from "@/components/rooms/InvitePicker";
import { MinutesView } from "@/components/rooms/MinutesView";
import { RoomFilePanel } from "@/components/rooms/RoomFilePanel";
import { VoiceBar } from "@/components/rooms/VoiceBar";
import { useRoomVoice } from "@/hooks/use-room-voice";
import { supabase } from "@/integrations/supabase/client";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  closeRoom,
  getRoomFile,
  inviteToRoom,
  removeFromRoom,
  respondToRoom,
  visitRoom,
} from "@/lib/rooms.functions";
import { fmtDateTime, fmtMonth, joinFacts } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { currentLang, tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/rooms/$roomId")({
  head: () => ({
    meta: [{ title: tr("غرفة — AuditNova") }, { name: "robots", content: "noindex" }],
  }),
  component: RoomPage,
});

/** Follows the room through Realtime; returns whether the connection is up. */
function useRoomChannel(roomId: string) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ["room", roomId] });
    const inRoom = { schema: "public", filter: `room_id=eq.${roomId}` };
    const ch = supabase
      .channel(`room-${roomId}`)
      .on("postgres_changes", { event: "INSERT", table: "room_messages", ...inRoom }, refresh)
      .on("postgres_changes", { event: "*", table: "room_decisions", ...inRoom }, refresh)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `id=eq.${roomId}` },
        refresh,
      )
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [qc, roomId]);
  return live;
}

function RoomPage() {
  const { roomId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const visitFn = useTypedServerFn(visitRoom);
  const fileFn = useTypedServerFn(getRoomFile);
  const respondFn = useTypedServerFn(respondToRoom);
  const inviteFn = useTypedServerFn(inviteToRoom);
  const removeFn = useTypedServerFn(removeFromRoom);
  const closeFn = useTypedServerFn(closeRoom);
  const [inviting, setInviting] = useState(false);
  const live = useRoomChannel(roomId);

  const { data, error, isLoading } = useQuery({
    queryKey: ["room", roomId],
    queryFn: () => visitFn({ roomId }),
    // Realtime brings changes at once; the timer keeps presence, and replaces it when it is down.
    refetchInterval: (q) =>
      q.state.data?.room.status === "closed" ? false : live ? 20_000 : 5_000,
    retry: 1,
  });
  const joined = Boolean(data?.me.joined);
  const open = data?.room.status === "open";
  const voice = useRoomVoice(roomId, data?.me.id, joined && open);
  // An event line (invoice added, G50 sent…) means the figures may have moved.
  const events = data?.messages.filter((m) => m.event).length ?? 0;
  const { data: file } = useQuery({
    queryKey: ["room-file", roomId, events],
    queryFn: () => fileFn({ roomId }),
    enabled: joined && open && Boolean(data?.room.file),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["room", roomId] });
    qc.invalidateQueries({ queryKey: ["rooms"] });
  };
  const onError = (e: Error) => toast.error(tr(e.message));
  const respond = useMutation({
    mutationFn: (join: boolean) => respondFn({ roomId, join }),
    onSuccess: (_r, join) => {
      refresh();
      if (!join) navigate({ to: "/dashboard/rooms" });
    },
    onError,
  });
  const invite = useMutation({
    mutationFn: (userId: string) => inviteFn({ roomId, userId }),
    onSuccess: () => {
      toast.success(tr("وصلت الدعوة"));
      refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (userId: string) => removeFn({ roomId, userId }),
    onSuccess: refresh,
    onError,
  });
  const close = useMutation({
    mutationFn: () => closeFn({ roomId }),
    onSuccess: () => {
      toast.success(tr("انتهت الجلسة، والمحضر جاهز"));
      refresh();
    },
    onError,
  });

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      <Link to="/dashboard/rooms">
        <ArrowRight className="me-1 h-4 w-4 ltr:rotate-180" /> {tr("كل الغرف")}
      </Link>
    </Button>
  );

  if (isLoading) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        {back}
        <p role="alert">
          {tr((error as Error)?.message ?? "هذه الغرفة غير موجودة أو لست مدعواً إليها")}
        </p>
      </div>
    );
  }

  const { room, me, members } = data;
  const canWrite = open && joined;
  const later = room.starts_at && new Date(room.starts_at) > new Date();

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
      {back}
      <header className="space-y-4 rounded-2xl bg-secondary p-4 text-secondary-foreground md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold">
              <bdi>{room.title}</bdi>
            </h1>
            <p className="mt-1 text-sm opacity-80">
              {joinFacts([
                room.kind === "office" ? tr("مكتب") : tr("اجتماع"),
                room.file && tr("G50 {{v0}}", { v0: fmtMonth(room.file.year, room.file.month) }),
                room.file?.company,
                later && fmtDateTime(room.starts_at!),
                !open && tr("انتهت"),
              ])}
            </p>
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {me.canInviteAnyone && (
                <Button
                  variant="outline"
                  className="border-white/30 bg-transparent text-inherit hover:bg-white/10 hover:text-inherit"
                  onClick={() => setInviting(true)}
                >
                  <UserPlus className="me-1 h-4 w-4" /> {tr("ادعُ شخصاً")}
                </Button>
              )}
              {me.canClose && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" disabled={close.isPending}>
                      <LogOut className="me-1 h-4 w-4" /> {tr("أنهِ الجلسة")}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{tr("تنهي الجلسة وتكتب المحضر؟")}</AlertDialogTitle>
                      <AlertDialogDescription>
                        {tr(
                          "تُغلق الغرفة على الجميع. عدد القرارات المسجّلة: {{v0}}، وكل قرار له مسؤول يصبح مهمة عنده.",
                          { v0: data.decisions.length },
                        )}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{tr("تابع الجلسة")}</AlertDialogCancel>
                      <AlertDialogAction onClick={() => close.mutate()}>
                        {tr("أنهِ الجلسة")}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          )}
        </div>
        <ul aria-label={tr("أعضاء الغرفة")} className="flex flex-wrap gap-2">
          {members.map((m) => {
            const heard = voice.view?.members[m.id];
            const onVoice = Boolean(heard) || voice.present.includes(m.id);
            return (
              <li
                key={m.id}
                className={cn(
                  "flex items-center gap-2 rounded-xl bg-white/10 py-1.5 pe-3 ps-1.5",
                  !m.here && !onVoice && open && "opacity-60",
                )}
              >
                <PersonAvatar
                  name={m.name}
                  accountType={m.accountType}
                  className={cn(
                    "h-9 w-9 transition-shadow",
                    (m.here || onVoice) && "ring-2 ring-emerald-400",
                    heard?.speaking && "ring-4 ring-amber-300",
                  )}
                />
                <span className="leading-tight">
                  <span className="block text-sm font-semibold">
                    <bdi>{m.id === me.id ? tr("أنت") : m.name}</bdi>
                  </span>
                  {open && (
                    <span className="text-xs opacity-80">
                      {heard?.state === "connecting"
                        ? tr("يتصل الصوت…")
                        : heard?.state === "unreachable"
                          ? tr("لا يصل الصوت")
                          : onVoice
                            ? tr("على الصوت")
                            : m.here
                              ? tr("داخل الغرفة")
                              : m.pending
                                ? tr("لم يجب بعد")
                                : tr("خارج الغرفة")}
                    </span>
                  )}
                </span>
                {heard?.muted ? (
                  <MicOff
                    role="img"
                    aria-label={tr("الميكروفون مكتوم")}
                    className="h-4 w-4 opacity-80"
                  />
                ) : (
                  heard && (
                    <AudioLines
                      role={heard.speaking ? "img" : undefined}
                      aria-hidden={!heard.speaking}
                      aria-label={heard.speaking ? tr("الصوت مسموع الآن") : undefined}
                      className={cn("h-4 w-4", heard.speaking ? "text-amber-300" : "opacity-40")}
                    />
                  )
                )}
                {me.canRemove && open && m.id !== me.id && (
                  <button
                    type="button"
                    aria-label={tr("أخرج {{v0}} من الغرفة", { v0: m.name })}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(m.id)}
                    className="-me-1 inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {canWrite && (
          <VoiceBar
            voice={voice}
            names={members.filter((m) => voice.present.includes(m.id)).map((m) => m.name)}
          />
        )}
      </header>

      {open && !joined && (
        <section className="mx-auto max-w-xl space-y-4 rounded-2xl border bg-card p-6 text-center">
          <h2 className="text-xl font-bold">{tr("أنت مدعو إلى هذه الغرفة")}</h2>
          <p className="text-muted-foreground">
            {room.file
              ? tr("ترى الملف وتشارك في الحديث بعد أن تقبل الدعوة.")
              : tr("تشارك في الحديث بعد أن تقبل الدعوة.")}
          </p>
          <div className="flex justify-center gap-2">
            <Button disabled={respond.isPending} onClick={() => respond.mutate(true)}>
              {tr("اقبل وادخل")}
            </Button>
            <Button
              variant="ghost"
              disabled={respond.isPending}
              onClick={() => respond.mutate(false)}
            >
              {tr("أعتذر")}
            </Button>
          </div>
        </section>
      )}

      {canWrite && (
        <div className={cn("grid gap-4", room.file && "lg:grid-cols-[minmax(0,1fr)_22rem]")}>
          {room.file &&
            (file ? (
              <RoomFilePanel
                roomId={roomId}
                file={file}
                company={room.file.company}
                isFileOwner={me.isFileOwner}
                canEdit={me.canEditFile}
              />
            ) : (
              <Skeleton className="h-96 w-full rounded-2xl" />
            ))}
          <section
            aria-label={tr("الحديث والقرارات")}
            className="min-w-0 self-start rounded-2xl border bg-card p-4"
          >
            <Tabs defaultValue="chat" dir={currentLang() === "ar" ? "rtl" : "ltr"}>
              <TabsList className="mb-3 grid w-full grid-cols-2">
                <TabsTrigger value="chat">{tr("المحادثة")}</TabsTrigger>
                <TabsTrigger value="decisions">
                  {tr("القرارات ({{v0}})", { v0: data.decisions.length })}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="chat">
                <ChatPanel data={data} canWrite />
              </TabsContent>
              <TabsContent value="decisions">
                <DecisionsPanel data={data} canWrite />
              </TabsContent>
            </Tabs>
          </section>
        </div>
      )}

      {!open && (
        <>
          {room.minutes && <MinutesView minutes={room.minutes} />}
          <section className="mx-auto max-w-3xl space-y-3 rounded-2xl border bg-card p-6 md:p-8">
            <h2 className="text-lg font-bold">{tr("القرارات والمهام")}</h2>
            <DecisionsPanel data={data} canWrite={false} />
          </section>
          <details className="mx-auto max-w-3xl rounded-2xl border bg-card p-4">
            <summary className="cursor-pointer font-semibold">{tr("محادثة الجلسة")}</summary>
            <div className="mt-3">
              <ChatPanel data={data} canWrite={false} />
            </div>
          </details>
        </>
      )}

      <Dialog open={inviting} onOpenChange={setInviting}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tr("ادعُ شخصاً إلى الغرفة")}</DialogTitle>
          </DialogHeader>
          {room.file && (
            <p className="text-sm text-muted-foreground">
              {tr("من تدعوه يرى مجاميع هذا التصريح والمحادثة، ولا يرى الفواتير ولا الأجور.")}
            </p>
          )}
          <InvitePicker
            picked={[]}
            exclude={members.map((m) => m.id)}
            onToggle={(p) => invite.mutate(p.id)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
