import { IdeaList } from "@/components/memo/IdeaList";
import { TextBox } from "@/components/memo/MarketEditor";
import { RowTable } from "@/components/memo/RowTable";
import { formatDzd } from "@/lib/financial-plan";
import type { MemoContent } from "@/lib/memo/content";
import { tr } from "@/lib/tr";

type Technical = MemoContent["technical"];

function Panel({
  title,
  note,
  children,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <div>
        <h2 className="font-bold">{title}</h2>
        <p className="text-sm text-muted-foreground">{note}</p>
      </div>
      {children}
    </section>
  );
}

/** The launch calendar: one bar per task, from its first month to its last. */
export function Calendar({ rows }: { rows: Technical["schedule"] }) {
  const tasks = rows.filter((r) => r.task.trim());
  if (!tasks.length) return null;
  const months = Math.max(6, ...tasks.map((r) => r.start + r.months - 1));
  return (
    <figure className="space-y-1.5">
      <figcaption className="sr-only">{tr("رزنامة الانطلاق بالأشهر")}</figcaption>
      {tasks.map((r, i) => (
        <div key={i} className="grid grid-cols-[minmax(5rem,11rem)_1fr] items-center gap-3 text-sm">
          <span className="truncate">
            <bdi>{r.task}</bdi>
          </span>
          <div
            className="grid h-6 rounded bg-muted"
            style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}
          >
            <span
              title={tr("من الشهر {{v0}} إلى الشهر {{v1}}", {
                v0: r.start,
                v1: r.start + r.months - 1,
              })}
              className="rounded bg-primary"
              style={{ gridColumn: `${r.start} / span ${r.months}` }}
            />
          </div>
        </div>
      ))}
      <div className="grid grid-cols-[minmax(5rem,11rem)_1fr] gap-3 text-xs text-muted-foreground">
        <span>{tr("الشهر")}</span>
        <div
          className="grid text-center tabular-nums"
          style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: months }, (_, m) => (
            <span key={m}>{months <= 12 || (m + 1) % 6 === 0 || m === 0 ? m + 1 : ""}</span>
          ))}
        </div>
      </div>
    </figure>
  );
}

export function TechnicalEditor({
  content,
  onChange,
}: {
  content: Technical;
  onChange: (content: Technical) => void;
}) {
  const equipment = content.equipment.reduce((sum, r) => sum + r.qty * r.price, 0);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr]">
        <Panel title={tr("الموارد البشرية")} note={tr("من سيعمل معك في البداية، وكم عددهم؟")}>
          <RowTable
            title={tr("الموارد البشرية")}
            rows={content.people}
            columns={[
              { kind: "text", key: "role", label: tr("الوظيفة") },
              { kind: "number", key: "count", label: tr("العدد"), max: 100000 },
            ]}
            blank={() => ({ role: "", count: 1 })}
            onChange={(people) => onChange({ ...content, people })}
            addLabel={tr("أضف وظيفة")}
            max={40}
          />
        </Panel>
        <Panel title={tr("المعدات")} note={tr("كل ما تشتريه قبل أن تبدأ العمل.")}>
          <RowTable
            title={tr("المعدات")}
            rows={content.equipment}
            columns={[
              { kind: "text", key: "name", label: tr("التجهيز") },
              { kind: "number", key: "qty", label: tr("العدد"), max: 1e6 },
              { kind: "number", key: "price", label: tr("سعر الوحدة (دج)") },
              { kind: "result", label: tr("المجموع"), of: (r) => formatDzd(r.qty * r.price) },
            ]}
            blank={() => ({ name: "", qty: 1, price: 0 })}
            onChange={(rows) => onChange({ ...content, equipment: rows })}
            addLabel={tr("أضف تجهيزاً")}
            footer={
              equipment > 0 && (
                <p className="text-sm">
                  {tr("مجموع المعدات:")} <strong>{formatDzd(equipment)}</strong>
                </p>
              )
            }
          />
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={tr("خطوات العمل")} note={tr("من وصول الطلب إلى تسليمه، بالترتيب.")}>
          <IdeaList
            numbered
            label={tr("خطوات العمل")}
            ideas={content.process}
            onChange={(process) => onChange({ ...content, process })}
            tint="bg-muted"
            hint={tr("أول خطوة")}
          />
        </Panel>
        <TextBox
          name={tr("الموقع")}
          question={tr("أين المحل أو الورشة؟ لماذا هذا المكان، وكم مساحته؟")}
          value={content.location}
          onChange={(location) => onChange({ ...content, location })}
        />
      </div>
      <Panel title={tr("رزنامة الانطلاق")} note={tr("الشهر 1 هو الشهر الذي تبدأ فيه.")}>
        <Calendar rows={content.schedule} />
        <RowTable
          title={tr("رزنامة الانطلاق")}
          rows={content.schedule}
          columns={[
            { kind: "text", key: "task", label: tr("المهمة") },
            { kind: "number", key: "start", label: tr("تبدأ في الشهر"), min: 1, max: 60 },
            { kind: "number", key: "months", label: tr("مدتها بالأشهر"), min: 1, max: 60 },
          ]}
          blank={() => {
            const last = content.schedule[content.schedule.length - 1];
            return {
              task: "",
              start: Math.min(60, last ? last.start + last.months : 1),
              months: 1,
            };
          }}
          onChange={(schedule) =>
            onChange({
              ...content,
              schedule: schedule.map((r) => ({
                ...r,
                start: Math.round(r.start),
                months: Math.round(r.months),
              })),
            })
          }
          addLabel={tr("أضف مهمة")}
          max={40}
        />
      </Panel>
    </div>
  );
}
