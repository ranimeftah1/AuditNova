import { useStudentFile } from "@/components/student/student-context";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { StudentInfo } from "@/lib/student.functions";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** Whole days from today to a date, in the reader's own calendar. */
export function daysLeft(date: string, now = new Date()): number {
  const [y, m, d] = date.split("-").map(Number);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}

export function countdown(date: string): { text: string; soon: boolean } {
  const n = daysLeft(date);
  if (n < 0) return { text: tr("مضى التاريخ"), soon: false };
  if (n === 0) return { text: tr("اليوم"), soon: true };
  if (n === 1) return { text: tr("غداً"), soon: true };
  return { text: tr("باقي {{v0}} يوماً", { v0: n }), soon: n <= 14 };
}

export function DatesCard() {
  const { file, setJourney } = useStudentFile();
  const { registerBy, defenseOn } = file.journey;
  const row = (
    id: string,
    label: string,
    value: string | null,
    set: (v: string | null) => void,
  ) => {
    const left = value ? countdown(value) : null;
    return (
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={id}>{label}</Label>
          {left && (
            <span
              className={cn(
                "text-sm",
                left.soon ? "font-semibold text-destructive" : "text-muted-foreground",
              )}
            >
              {left.text}
            </span>
          )}
        </div>
        <Input
          id={id}
          type="date"
          value={value ?? ""}
          onChange={(e) => set(e.target.value || null)}
        />
      </div>
    );
  };
  return (
    <section className="space-y-4 rounded-2xl border bg-card p-5">
      <h2 className="font-bold">{tr("مواعيدي")}</h2>
      {row("register-by", tr("آخر أجل للتسجيل"), registerBy, (v) => setJourney({ registerBy: v }))}
      {row("defense-on", tr("تاريخ المناقشة"), defenseOn, (v) => setJourney({ defenseOn: v }))}
    </section>
  );
}

const LEVELS: { id: StudentInfo["level"]; name: string }[] = [
  { id: "", name: "—" },
  { id: "licence", name: "ليسانس" },
  { id: "master", name: "ماستر" },
  { id: "engineer", name: "مهندس دولة" },
  { id: "doctorate", name: "دكتوراه" },
];
export const levelName = (id: StudentInfo["level"]) =>
  LEVELS.find((l) => l.id === id && id)?.name ?? "";

/** What goes on the first page of the memo and of the slides. */
export function CoverCard() {
  const { file, setJourney } = useStudentFile();
  const { info } = file.journey;
  const set = (patch: Partial<StudentInfo>) => setJourney({ info: { ...info, ...patch } });
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <div>
        <h2 className="font-bold">{tr("صفحة الغلاف")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("تظهر في الملف المطبوع وفي أول شريحة.")}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="students">{tr("الطلبة، كل اسم في سطر")}</Label>
        <Textarea
          id="students"
          rows={2}
          maxLength={600}
          value={info.students}
          onChange={(e) => set({ students: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="supervisor-name">{tr("الأستاذ المشرف")}</Label>
        <Input
          id="supervisor-name"
          maxLength={200}
          value={info.supervisor}
          onChange={(e) => set({ supervisor: e.target.value })}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="university">{tr("الجامعة والكلية")}</Label>
        <Input
          id="university"
          maxLength={200}
          value={info.university}
          onChange={(e) => set({ university: e.target.value })}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="field">{tr("التخصص")}</Label>
          <Input
            id="field"
            maxLength={200}
            value={info.field}
            onChange={(e) => set({ field: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="level">{tr("الشهادة")}</Label>
          <select
            id="level"
            value={info.level}
            onChange={(e) => set({ level: e.target.value as StudentInfo["level"] })}
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.name)}
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
