/** A calendar file (RFC 5545) that phones, Outlook and Google Calendar open. */
export type CalendarEvent = { uid: string; day: string; title: string; note?: string };

const escape = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const compact = (day: string) => day.replace(/-/g, "");
const nextDay = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Lines are cut at 75 bytes, and an Arabic letter takes two. */
function fold(line: string): string {
  const out: string[] = [];
  let part = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) {
      out.push(part);
      part = "";
      size = 0;
    }
    part += ch;
    size += n;
  }
  return [...out, part].join("\r\n ");
}

/** Whole-day events, with a reminder three days before and one the day before, at nine. */
export function calendarFile(name: string, events: CalendarEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const alarm = (before: string, title: string) => [
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(title)}`,
    `TRIGGER:-${before}`,
    "END:VALARM",
  ];
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AuditNova//Echeances//FR",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${escape(name)}`,
    ...events.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(e.day)}`,
      `DTEND;VALUE=DATE:${compact(nextDay(e.day))}`,
      `SUMMARY:${escape(e.title)}`,
      ...(e.note ? [`DESCRIPTION:${escape(e.note)}`] : []),
      "TRANSP:TRANSPARENT",
      ...alarm("PT63H", e.title),
      ...alarm("PT15H", e.title),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
