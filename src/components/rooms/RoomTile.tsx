import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ROOM_SEATS } from "@/lib/rooms-rules";
import { fmtDateTime, fmtMonth, joinFacts } from "@/lib/format-time";
import type { RoomCard } from "@/lib/rooms.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Seat = RoomCard["members"][number] | null;

function SeatDot({ seat }: { seat: Seat }) {
  if (!seat) {
    return (
      <span
        aria-hidden="true"
        className="h-9 w-9 rounded-full border-2 border-dashed border-border"
      />
    );
  }
  const state = seat.here ? tr("داخل الغرفة") : seat.pending ? tr("لم يجب بعد") : tr("خارج الغرفة");
  return (
    <span
      title={`${seat.name} (${state})`}
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold",
        seat.here
          ? "bg-secondary text-secondary-foreground"
          : seat.pending
            ? "border-2 border-dashed border-primary/50 text-muted-foreground"
            : "bg-muted text-muted-foreground",
      )}
    >
      {seat.name.charAt(0)}
      {seat.here && (
        <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-card bg-success" />
      )}
    </span>
  );
}

/** One room of the floor plan: its table, the people around it, and its door. */
export function RoomTile({
  room,
  onRespond,
  busy,
}: {
  room: RoomCard;
  onRespond: (join: boolean) => void;
  busy: boolean;
}) {
  const seats: Seat[] = Array.from(
    { length: ROOM_SEATS[room.kind] },
    (_, i) => room.members[i] ?? null,
  );
  const top = room.kind === "office" ? seats.slice(0, 1) : seats.slice(0, 4);
  const bottom = room.kind === "office" ? seats.slice(1) : seats.slice(4);
  const here = room.members.filter((m) => m.here).length;
  const later = room.starts_at && new Date(room.starts_at) > new Date();

  return (
    <article
      className={cn(
        "relative flex min-w-0 flex-col gap-3 bg-card p-4",
        room.kind === "office" ? "grow-[2] basis-60" : "grow-[4] basis-80",
      )}
    >
      {/* The door to the corridor below: open once the invitation is accepted. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute -bottom-2 start-8 h-2 w-14",
          room.myStatus === "joined" ? "bg-card" : "bg-muted-foreground/60",
        )}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-bold">
            <bdi>{room.title}</bdi>
          </h3>
          <p className="text-sm text-muted-foreground">
            {joinFacts([room.kind === "office" ? tr("مكتب") : tr("اجتماع"), room.file?.company])}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-3 py-0.5 text-xs font-bold",
            here > 0
              ? "bg-success/15 text-emerald-800 dark:text-emerald-300"
              : "bg-muted text-muted-foreground",
          )}
        >
          {here > 0 ? tr("مباشر") : later ? fmtDateTime(room.starts_at!) : tr("مفتوحة")}
        </span>
      </div>

      <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-2">
        <div className="flex gap-3">
          {top.map((s, i) => (
            <SeatDot key={i} seat={s} />
          ))}
        </div>
        <div
          className={cn(
            "flex min-h-12 w-full items-center justify-center bg-accent px-4 py-2 text-center text-sm font-bold text-accent-foreground",
            room.kind === "office" ? "max-w-44 rounded-md" : "max-w-72 rounded-full",
          )}
        >
          {room.file
            ? tr("G50 {{v0}}", { v0: fmtMonth(room.file.year, room.file.month) })
            : tr("حديث بلا ملف")}
        </div>
        <div className="flex gap-3">
          {bottom.map((s, i) => (
            <SeatDot key={i} seat={s} />
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {tr("داخلها الآن: {{v0}} من {{v1}}", { v0: here, v1: room.members.length })}
        </span>
        {room.myStatus === "invited" ? (
          <span className="flex gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => onRespond(false)}>
              {tr("أعتذر")}
            </Button>
            <Button disabled={busy} onClick={() => onRespond(true)}>
              {tr("اقبل وادخل")}
            </Button>
          </span>
        ) : (
          <Button asChild>
            <Link to="/dashboard/rooms/$roomId" params={{ roomId: room.id }}>
              {tr("ادخل")}
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}
