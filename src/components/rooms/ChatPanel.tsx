import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { sendRoomMessage, type visitRoom } from "@/lib/rooms.functions";
import { eventText } from "@/lib/room-event-text";
import { fmtTime } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Room = Awaited<ReturnType<typeof visitRoom>>;

export function ChatPanel({ data, canWrite }: { data: Room; canWrite: boolean }) {
  const qc = useQueryClient();
  const sendFn = useTypedServerFn(sendRoomMessage);
  const [text, setText] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const last = data.messages[data.messages.length - 1]?.id;
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [last]);

  const send = useMutation({
    mutationFn: () => sendFn({ roomId: data.room.id, body: text }),
    onSuccess: () => {
      setText("");
      qc.invalidateQueries({ queryKey: ["room", data.room.id] });
    },
    onError: (e: Error) => toast.error(tr(e.message)),
  });
  const submit = () => {
    if (text.trim() && !send.isPending) send.mutate();
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={list}
        role="log"
        aria-label={tr("محادثة الغرفة")}
        tabIndex={0}
        className="h-80 space-y-3 overflow-y-auto rounded-xl bg-muted/50 p-3 lg:h-[26rem]"
      >
        {data.messages.map((m) =>
          m.event ? (
            <p key={m.id} className="px-2 text-center text-sm text-muted-foreground">
              {eventText(m.event, m.author)} <time dateTime={m.at}>{fmtTime(m.at)}</time>
            </p>
          ) : (
            <div key={m.id} className={cn("max-w-[88%]", m.mine ? "me-auto" : "ms-auto")}>
              <p
                dir="auto"
                className={cn(
                  "whitespace-pre-wrap break-words rounded-2xl px-3 py-2",
                  m.mine ? "bg-primary text-primary-foreground" : "border bg-card",
                )}
              >
                {m.text}
              </p>
              <p className="mt-0.5 px-1 text-xs text-muted-foreground">
                <bdi>{m.mine ? tr("أنت") : m.author}</bdi>{" "}
                <time dateTime={m.at}>{fmtTime(m.at)}</time>
              </p>
            </div>
          ),
        )}
      </div>
      {canWrite && (
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Textarea
            rows={2}
            value={text}
            maxLength={2000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            aria-label={tr("اكتب رسالة")}
            placeholder={tr("اكتب رسالة")}
            className="min-h-11 resize-none"
          />
          <Button
            type="submit"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-label={tr("أرسل")}
            disabled={!text.trim() || send.isPending}
          >
            <Send className="h-4 w-4 rtl:-scale-x-100" />
          </Button>
        </form>
      )}
    </div>
  );
}
