import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InvitePicker, type Pick } from "@/components/rooms/InvitePicker";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { createRoom, roomContacts } from "@/lib/rooms.functions";
import { fmtMonth, joinFacts } from "@/lib/format-time";
import type { RoomKind } from "@/lib/rooms-rules";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** The last twelve months, most recent first: the ones a G50 is prepared for. */
function recentMonths() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-11 flex-1 rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        on
          ? "border-secondary bg-secondary text-secondary-foreground"
          : "border-input hover:bg-muted/50",
      )}
    >
      {children}
    </button>
  );
}

export function NewRoomDialog({
  open,
  onOpenChange,
  accountType,
  kind: startKind = "meeting",
  topic = "",
  include,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountType: string;
  kind?: RoomKind;
  topic?: string;
  include?: string;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const createFn = useTypedServerFn(createRoom);
  const contactsFn = useTypedServerFn(roomContacts);
  const { data: contacts } = useQuery({
    queryKey: ["room-contacts", include ?? ""],
    queryFn: () => contactsFn({ include }),
    enabled: open,
  });

  const months = recentMonths();
  const canHaveFile = accountType === "enterprise" || accountType === "professional";
  const [kind, setKind] = useState<RoomKind>(startKind);
  const [title, setTitle] = useState(topic);
  const [withFile, setWithFile] = useState(canHaveFile && !topic);
  const [period, setPeriod] = useState("0");
  const [client, setClient] = useState("");
  const [picked, setPicked] = useState<Pick[]>([]);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");

  // Each opening starts from what brought the person here.
  useEffect(() => {
    if (!open) return;
    setKind(startKind);
    setTitle(topic);
    setWithFile(canHaveFile && !topic);
    setPicked([]);
    setLater(false);
    setWhen("");
  }, [open, startKind, topic, canHaveFile]);

  // The author of the post the room is about is invited from the start.
  useEffect(() => {
    if (!open || !include) return;
    const p = contacts?.contacts.find((c) => c.id === include);
    if (p) setPicked((cur) => (cur.length ? cur : [{ id: p.id, name: p.name }]));
  }, [open, include, contacts]);

  const clients = contacts?.clients ?? [];
  const isAccountant = accountType === "professional";
  const month = months[Number(period)];
  const clientId = client || clients[0]?.id || "";
  // On a client's file the accountant meets the company; the company invites the others.
  const companyRoom = withFile && isAccountant;
  const noClient = companyRoom && !!contacts && clients.length === 0;

  const create = useMutation({
    mutationFn: () => {
      const name =
        title.trim() ||
        (withFile ? tr("مراجعة G50 {{v0}}", { v0: fmtMonth(month.year, month.month) }) : "");
      if (!name) throw new Error("اكتب موضوع الغرفة");
      if (later && !when) throw new Error("اختر تاريخ الموعد وساعته");
      return createFn({
        title: name,
        kind,
        file: withFile
          ? { ...month, ownerId: isAccountant ? clientId || undefined : undefined }
          : null,
        invitees: companyRoom ? [] : picked.map((p) => p.id),
        startsAt: later ? new Date(when).toISOString() : null,
      });
    },
    onSuccess: ({ id }) => {
      qc.invalidateQueries({ queryKey: ["rooms"] });
      onOpenChange(false);
      if (later) toast.success(tr("حُجزت الغرفة ووصلت الدعوات"));
      else navigate({ to: "/dashboard/rooms/$roomId", params: { roomId: id } });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("افتح غرفة")}</DialogTitle>
          <DialogDescription>
            {tr("ادعُ من تحتاج، وتحدثوا حول نفس الملف، واخرجوا بمحضر ومهام.")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="flex gap-2">
            <Choice on={kind === "meeting"} onClick={() => setKind("meeting")}>
              {tr("اجتماع، حتى 8 أشخاص")}
            </Choice>
            <Choice on={kind === "office"} onClick={() => setKind("office")}>
              {tr("مكتب، حتى 3 أشخاص")}
            </Choice>
          </div>

          {canHaveFile && (
            <div className="space-y-2">
              <Label>{tr("ماذا على الطاولة؟")}</Label>
              <div className="flex gap-2">
                <Choice on={withFile} onClick={() => setWithFile(true)}>
                  {tr("تصريح G50")}
                </Choice>
                <Choice on={!withFile} onClick={() => setWithFile(false)}>
                  {tr("حديث بلا ملف")}
                </Choice>
              </div>
              {withFile && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {isAccountant && clients.length > 0 && (
                    <Select value={clientId} onValueChange={setClient}>
                      <SelectTrigger aria-label={tr("ملف أي مؤسسة؟")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {clients.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Select value={period} onValueChange={setPeriod}>
                    <SelectTrigger aria-label={tr("شهر التصريح")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {months.map((m, i) => (
                        <SelectItem key={i} value={String(i)}>
                          {fmtMonth(m.year, m.month)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {noClient && (
                <p className="text-sm text-muted-foreground">
                  {tr("لا توجد مؤسسة فتحت لك ملفها بعد. تدعوك المؤسسة من صفحة «محاسبي».")}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="room-title">{tr("الموضوع")}</Label>
            <Input
              id="room-title"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                withFile
                  ? tr("مراجعة G50 {{v0}}", { v0: fmtMonth(month.year, month.month) })
                  : tr("مثال: عقد المورد الجديد")
              }
            />
          </div>

          {companyRoom ? (
            !noClient && (
              <p className="rounded-lg bg-muted p-3 text-sm">
                {tr("تصل الدعوة إلى المؤسسة صاحبة الملف. وهي وحدها تدعو أشخاصاً آخرين إلى ملفها.")}
              </p>
            )
          ) : (
            <div className="space-y-1.5">
              <Label>{tr("من تدعو؟")}</Label>
              {picked.length > 0 && (
                <p className="text-sm">{joinFacts(picked.map((p) => p.name))}</p>
              )}
              <InvitePicker
                include={include}
                picked={picked}
                onToggle={(p) =>
                  setPicked((cur) =>
                    cur.some((x) => x.id === p.id)
                      ? cur.filter((x) => x.id !== p.id)
                      : [...cur, p].slice(0, 7),
                  )
                }
              />
            </div>
          )}

          <div className="space-y-2">
            <div className="flex gap-2">
              <Choice on={!later} onClick={() => setLater(false)}>
                {tr("الآن")}
              </Choice>
              <Choice on={later} onClick={() => setLater(true)}>
                {tr("في موعد")}
              </Choice>
            </div>
            {later && (
              <Input
                type="datetime-local"
                aria-label={tr("تاريخ الموعد وساعته")}
                value={when}
                onChange={(e) => setWhen(e.target.value)}
              />
            )}
          </div>

          <Button type="submit" className="w-full" disabled={create.isPending || noClient}>
            {create.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {later ? tr("احجز الغرفة وأرسل الدعوات") : tr("افتح الغرفة وأرسل الدعوات")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
