import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IdeaList } from "@/components/memo/IdeaList";
import { TextBox } from "@/components/memo/MarketEditor";
import { countdown } from "@/components/student/StudentCards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CHAPTER_STATES,
  REFERENCE_KINDS,
  referenceLine,
  sortedReferences,
  type StudentWorks,
} from "@/lib/student/works";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function ListBox({
  title,
  question,
  ideas,
  onChange,
  hint,
  numbered,
}: {
  title: string;
  question: string;
  ideas: string[];
  onChange: (ideas: string[]) => void;
  hint?: string;
  numbered?: boolean;
}) {
  return (
    <section className="flex flex-col rounded-2xl border bg-card p-4">
      <h2 className="font-bold">{title}</h2>
      <p className="mb-3 mt-0.5 text-sm text-muted-foreground">{question}</p>
      <IdeaList
        label={title}
        ideas={ideas}
        onChange={onChange}
        tint="bg-muted"
        hint={hint}
        numbered={numbered}
      />
    </section>
  );
}

const STATE_NAMES: Record<(typeof CHAPTER_STATES)[number], string> = {
  todo: "لم يبدأ",
  writing: "قيد الكتابة",
  review: "عند المشرف",
  done: "انتهى",
};

type Research = StudentWorks["research"];

export function ResearchEditor({
  content,
  onChange,
}: {
  content: Research;
  onChange: (content: Research) => void;
}) {
  const set = (patch: Partial<Research>) => onChange({ ...content, ...patch });
  const setChapter = (i: number, patch: Partial<Research["chapters"][number]>) =>
    set({ chapters: content.chapters.map((c, j) => (j === i ? { ...c, ...patch } : c)) });

  return (
    <div className="space-y-4">
      <TextBox
        name={tr("الإشكالية")}
        question={tr("سؤال واحد. هل يمكن الإجابة عنه بمعطيات تستطيع الوصول إليها؟")}
        value={content.question}
        onChange={(question) => set({ question })}
      />
      <div className="grid gap-4 md:grid-cols-3">
        <ListBox
          title={tr("الأسئلة الفرعية")}
          question={tr("ما يجب أن تعرفه لتجيب عن الإشكالية.")}
          ideas={content.subQuestions}
          onChange={(subQuestions) => set({ subQuestions })}
          numbered
        />
        <ListBox
          title={tr("الفرضيات")}
          question={tr("جواب مؤقت تثبته الدراسة أو تنفيه.")}
          ideas={content.hypotheses}
          onChange={(hypotheses) => set({ hypotheses })}
          numbered
        />
        <ListBox
          title={tr("الأهداف")}
          question={tr("ماذا يصبح ممكناً بعد هذه الدراسة؟")}
          ideas={content.goals}
          onChange={(goals) => set({ goals })}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <TextBox
          name={tr("المنهج والأدوات")}
          question={tr("وصفي، تحليلي، دراسة حالة؟ وبأي أداة: استبيان، مقابلة، وثائق؟")}
          value={content.method}
          onChange={(method) => set({ method })}
        />
        <TextBox
          name={tr("ميدان الدراسة والعينة")}
          question={tr("أين، من، كم، وفي أي فترة؟")}
          value={content.field}
          onChange={(field) => set({ field })}
        />
      </div>

      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-bold">{tr("الفصول وتواريخها")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("تاريخ لكل فصل يمنع تراكم الكتابة في آخر شهر.")}
          </p>
        </div>
        <ul className="space-y-2">
          {content.chapters.map((c, i) => {
            const left = c.due && c.state !== "done" ? countdown(c.due) : null;
            return (
              <li
                key={i}
                className="grid grid-cols-2 items-center gap-2 rounded-xl border p-3 md:grid-cols-[minmax(0,1fr)_10rem_9rem_7rem_2.25rem] md:border-0 md:p-0"
              >
                <Input
                  dir="auto"
                  aria-label={tr("عنوان الفصل {{v0}}", { v0: i + 1 })}
                  placeholder={tr("عنوان الفصل {{v0}}", { v0: i + 1 })}
                  className="col-span-2 md:col-span-1"
                  maxLength={300}
                  value={c.title}
                  onChange={(e) => setChapter(i, { title: e.target.value })}
                />
                <Input
                  type="date"
                  aria-label={tr("تاريخ الفصل {{v0}}", { v0: i + 1 })}
                  value={c.due}
                  onChange={(e) => setChapter(i, { due: e.target.value })}
                />
                <select
                  aria-label={tr("حالة الفصل {{v0}}", { v0: i + 1 })}
                  className={selectClass}
                  value={c.state}
                  onChange={(e) => setChapter(i, { state: e.target.value as typeof c.state })}
                >
                  {CHAPTER_STATES.map((s) => (
                    <option key={s} value={s}>
                      {tr(STATE_NAMES[s])}
                    </option>
                  ))}
                </select>
                <span
                  className={cn(
                    "text-sm",
                    left?.soon ? "font-semibold text-destructive" : "text-muted-foreground",
                  )}
                >
                  {left?.text}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="justify-self-end"
                  aria-label={tr("احذف الفصل {{v0}}", { v0: i + 1 })}
                  onClick={() => set({ chapters: content.chapters.filter((_, j) => j !== i) })}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
        {content.chapters.length < 30 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              set({ chapters: [...content.chapters, { title: "", due: "", state: "todo" }] })
            }
          >
            <Plus aria-hidden /> {tr("أضف فصلاً")}
          </Button>
        )}
      </section>
    </div>
  );
}

const KIND_NAMES: Record<(typeof REFERENCE_KINDS)[number], string> = {
  book: "كتاب",
  article: "مقال",
  thesis: "مذكرة أو أطروحة",
  law: "نص قانوني",
  web: "موقع",
};

type References = StudentWorks["references"];
type Reference = References["items"][number];
const blankReference = (): Reference => ({
  kind: "book",
  authors: "",
  year: "",
  title: "",
  source: "",
  pages: "",
  url: "",
  note: "",
});

export function ReferencesEditor({
  content,
  onChange,
}: {
  content: References;
  onChange: (content: References) => void;
}) {
  const { items } = content;
  const set = (i: number, patch: Partial<Reference>) =>
    onChange({ items: items.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const list = sortedReferences(items);
  const box = (
    i: number,
    key: Exclude<keyof Reference, "kind">,
    label: string,
    className = "",
    hint?: string,
  ) => (
    <label className={cn("block space-y-1", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <Input
        dir={key === "url" || key === "year" ? "ltr" : "auto"}
        placeholder={hint}
        maxLength={key === "url" ? 1000 : key === "note" ? 2000 : key === "authors" ? 300 : 500}
        value={items[i][key]}
        onChange={(e) => set(i, { [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {items.map((r, i) => (
          <li key={i} className="grid gap-3 rounded-2xl border bg-card p-4 sm:grid-cols-6">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs text-muted-foreground">{tr("النوع")}</span>
              <select
                className={selectClass}
                value={r.kind}
                onChange={(e) => set(i, { kind: e.target.value as Reference["kind"] })}
              >
                {REFERENCE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {tr(KIND_NAMES[k])}
                  </option>
                ))}
              </select>
            </label>
            {box(i, "authors", tr("المؤلف أو الهيئة"), "sm:col-span-3")}
            {box(i, "year", tr("السنة"), "sm:col-span-1", "2024")}
            {box(i, "title", tr("العنوان"), "sm:col-span-6")}
            {box(i, "source", tr("الناشر أو المجلة أو الجامعة"), "sm:col-span-3")}
            {box(i, "pages", tr("الصفحات"), "sm:col-span-1", "12-30")}
            {box(i, "url", tr("الرابط"), "sm:col-span-2")}
            {box(i, "note", tr("ما استفدته منه، وفي أي صفحة"), "sm:col-span-5")}
            <div className="flex items-end justify-end">
              <Button
                size="icon"
                variant="ghost"
                aria-label={tr("احذف المرجع: {{v0}}", { v0: r.title || String(i + 1) })}
                onClick={() => onChange({ items: items.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {items.length < 300 && (
        <Button variant="outline" onClick={() => onChange({ items: [...items, blankReference()] })}>
          <Plus aria-hidden /> {tr("أضف مرجعاً")}
        </Button>
      )}

      {list.length > 0 && (
        <section className="space-y-3 rounded-2xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">{tr("قائمة المراجع كما تظهر في المذكرة")}</h2>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void navigator.clipboard
                  .writeText(list.map(referenceLine).join("\n"))
                  .then(() => toast.success(tr("نُسخت القائمة")))
                  .catch(() => toast.error(tr("لم تُنسخ. حدّد النص وانسخه بيدك.")))
              }
            >
              <Copy aria-hidden /> {tr("انسخ القائمة")}
            </Button>
          </div>
          <ol className="list-decimal space-y-1.5 ps-5 text-sm">
            {list.map((r, i) => (
              <li key={i} dir="auto" className="break-words">
                {referenceLine(r)}
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            {tr("طريقة المؤلف والسنة. إذا طلبت كليتك طريقة أخرى، فعدّل القائمة بعد نسخها.")}
          </p>
        </section>
      )}
    </div>
  );
}
