import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import {
  addRoomDecision,
  removeRoomDecision,
  tickRoomDecision,
  type visitRoom,
} from "@/lib/rooms.functions";
import { fmtDate, joinFacts } from "@/lib/format-time";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Room = Awaited<ReturnType<typeof visitRoom>>;
const NOBODY = "none";

/** What the room decided, who does it and by when. After closing, the list becomes the tasks. */
export function DecisionsPanel({ data, canWrite }: { data: Room; canWrite: boolean }) {
  const qc = useQueryClient();
  const addFn = useTypedServerFn(addRoomDecision);
  const tickFn = useTypedServerFn(tickRoomDecision);
  const removeFn = useTypedServerFn(removeRoomDecision);
  const [body, setBody] = useState("");
  const [assignee, setAssignee] = useState(NOBODY);
  const [due, setDue] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["room", data.room.id] });
  const onError = (e: Error) => toast.error(tr(e.message));

  const add = useMutation({
    mutationFn: () =>
      addFn({
        roomId: data.room.id,
        body,
        assigneeId: assignee === NOBODY ? null : assignee,
        dueDate: due || null,
      }),
    onSuccess: () => {
      setBody("");
      setAssignee(NOBODY);
      setDue("");
      refresh();
    },
    onError,
  });
  const tick = useMutation({
    mutationFn: (v: { id: string; done: boolean }) => tickFn(v),
    onSuccess: refresh,
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeFn({ id }),
    onSuccess: refresh,
    onError,
  });

  return (
    <div className="space-y-4">
      {data.decisions.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {canWrite
            ? tr("اكتب ما اتفقتم عليه: يظهر في المحضر ويصبح مهمة عند صاحبه.")
            : tr("لم يُسجَّل أي قرار.")}
        </p>
      )}
      <ul className="space-y-2">
        {data.decisions.map((d) => (
          <li key={d.id} className="flex items-start gap-3 rounded-xl bg-muted/60 p-3">
            <Checkbox
              id={`dec-${d.id}`}
              className="mt-1"
              checked={d.done}
              disabled={!d.canTick || tick.isPending}
              aria-label={tr("أُنجز: {{v0}}", { v0: d.body })}
              onCheckedChange={(v) => tick.mutate({ id: d.id, done: v === true })}
            />
            <div className="min-w-0 flex-1">
              <p className={cn("break-words", d.done && "text-muted-foreground line-through")}>
                <bdi>{d.body}</bdi>
              </p>
              <p className="text-sm text-muted-foreground">
                {joinFacts([
                  d.assignee ? tr("على {{v0}}", { v0: d.assignee }) : tr("بلا مسؤول"),
                  d.due_date && tr("قبل {{v0}}", { v0: fmtDate(d.due_date) }),
                ])}
              </p>
            </div>
            {d.canRemove && (
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("احذف القرار: {{v0}}", { v0: d.body })}
                onClick={() => remove.mutate(d.id)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {canWrite && (
        <form
          className="space-y-2 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (body.trim()) add.mutate();
          }}
        >
          <Input
            value={body}
            maxLength={500}
            onChange={(e) => setBody(e.target.value)}
            aria-label={tr("نص القرار")}
            placeholder={tr("مثال: إيداع التصريح في قباضة الضرائب")}
          />
          <div className="grid grid-cols-2 gap-2">
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger aria-label={tr("المسؤول عن التنفيذ")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOBODY}>{tr("من المسؤول؟")}</SelectItem>
                {data.members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              aria-label={tr("الأجل")}
            />
          </div>
          <Button type="submit" className="w-full" disabled={!body.trim() || add.isPending}>
            <Plus className="me-1 h-4 w-4" /> {tr("سجّل القرار")}
          </Button>
        </form>
      )}
    </div>
  );
}
