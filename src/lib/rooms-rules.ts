/**
 * Rules of the work rooms, as pure functions: which figures a file room shows,
 * who may invite whom, and what the minutes contain. The server applies them;
 * the database rules (see the community_rooms migration) enforce who reads what.
 */
import type { G50Input, G50Result } from "@/lib/tax/calculations";

export const ROOM_SEATS = { office: 3, meeting: 8 } as const;
export type RoomKind = keyof typeof ROOM_SEATS;

/** Lines the server adds to a room's conversation; the text is written at display time. */
export type RoomEventCode =
  | "room_opened"
  | "invoice_added"
  | "g50_sent"
  | "g50_validated"
  | "g50_returned"
  | "room_closed";
export type RoomEvent = { code: RoomEventCode; v?: Record<string, string | number> };

const fromData = (l: { source?: string }) => l.source === "invoices" || l.source === "payroll";

/**
 * The G50 as it stands right now: lines from the month's invoices and payslips,
 * plus what was typed by hand in the saved declaration (manual lines, IBS, TLS, credit).
 */
export function liveG50Input({
  year,
  month,
  saved,
  sources,
  credit,
  quarterly,
  advance,
}: {
  year: number;
  month: number;
  saved: G50Input | null;
  sources: Pick<G50Input, "tvaLines" | "payrollLines">;
  credit: number;
  /** From the company card, as in the saved declaration. */
  quarterly?: boolean;
  advance?: G50Input["advance"];
}): G50Input {
  return {
    year,
    month,
    quarterly: quarterly || undefined,
    advance,
    tvaLines: [...sources.tvaLines, ...(saved?.tvaLines ?? []).filter((l) => !fromData(l))],
    payrollLines: [
      ...sources.payrollLines,
      ...(saved?.payrollLines ?? []).filter((l) => !fromData(l)),
    ],
    tlsActivity: saved?.tlsActivity ?? "none",
    tlsBase: saved?.tlsBase ?? 0,
    ibsRegime: saved?.ibsRegime ?? "standard",
    ibsBase: saved?.ibsBase ?? 0,
    previousIbsAnnual: saved?.previousIbsAnnual,
    tvaCreditCarried: (saved ? saved.tvaCreditCarried : undefined) ?? credit,
  };
}

/** Do the saved declaration and the live figures say the same thing? */
export function sameG50(saved: G50Result | null | undefined, live: G50Result): boolean {
  if (!saved) return false;
  const key = (r: G50Result) =>
    [
      r.tva.collectee,
      r.tva.deductible,
      r.tva.creditCarried,
      r.payroll.totalGross,
      r.payroll.totalIrg,
      r.tls.amount,
      r.ibs.acompte,
      r.totalDue,
    ].join("|");
  return key(saved) === key(live);
}

type RoomForRules = { created_by: string | null; file_owner_id: string | null; status: string };

/**
 * On a company's file only the company opens the door to others; its accountant
 * can bring the company itself. Without a file, the host invites.
 */
export function canInvite({
  me,
  target,
  room,
}: {
  me: string;
  target: string;
  room: RoomForRules;
}): boolean {
  if (room.status !== "open" || me === target) return false;
  if (room.file_owner_id) {
    if (me === room.file_owner_id) return true;
    return me === room.created_by && target === room.file_owner_id;
  }
  return me === room.created_by;
}

export type Minutes = {
  title: string;
  openedAt: string;
  closedAt: string;
  minutes: number;
  people: { name: string; host: boolean }[];
  decisions: { body: string; assignee: string | null; due_date: string | null }[];
  file: {
    company: string;
    year: number;
    month: number;
    openingTotal: number;
    closingTotal: number;
    invoicesAdded: number;
    status: string;
  } | null;
};

export function buildMinutes(input: {
  title: string;
  openedAt: string;
  closedAt: string;
  members: { id: string; name: string; role: string; last_seen_at: string | null }[];
  decisions: { body: string; assignee_id: string | null; due_date: string | null }[];
  events: { code: string }[];
  file: Omit<NonNullable<Minutes["file"]>, "invoicesAdded"> | null;
}): Minutes {
  const names = new Map(input.members.map((m) => [m.id, m.name]));
  const ms = new Date(input.closedAt).getTime() - new Date(input.openedAt).getTime();
  return {
    title: input.title,
    openedAt: input.openedAt,
    closedAt: input.closedAt,
    minutes: Math.max(1, Math.floor(ms / 60_000)),
    // Only those who came in, the host first.
    people: input.members
      .filter((m) => m.last_seen_at)
      .map((m) => ({ name: m.name, host: m.role === "host" }))
      .sort((a, b) => Number(b.host) - Number(a.host)),
    decisions: input.decisions.map((d) => ({
      body: d.body,
      assignee: (d.assignee_id && names.get(d.assignee_id)) || null,
      due_date: d.due_date,
    })),
    file: input.file && {
      ...input.file,
      invoicesAdded: input.events.filter((e) => e.code === "invoice_added").length,
    },
  };
}
