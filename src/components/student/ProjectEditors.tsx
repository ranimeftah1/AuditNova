import { ExternalLink } from "lucide-react";
import { TextBox } from "@/components/memo/MarketEditor";
import { RowTable } from "@/components/memo/RowTable";
import { ListBox } from "@/components/student/ResearchEditors";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ABSTRACT_MAX_LINES,
  abstractLines,
  INNOVATION_KINDS,
  PROTOTYPE_STATES,
  type StudentWorks,
} from "@/lib/student/works";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Innovation = StudentWorks["innovation"];
export const INNOVATION_NAMES: Record<(typeof INNOVATION_KINDS)[number], string> = {
  product: "منتوج جديد",
  service: "خدمة جديدة",
  process: "طريقة صنع أو عمل جديدة",
  model: "نموذج عمل جديد",
  technology: "تقنية جديدة",
};

export function InnovationEditor({
  content,
  onChange,
}: {
  content: Innovation;
  onChange: (content: Innovation) => void;
}) {
  const set = (patch: Partial<Innovation>) => onChange({ ...content, ...patch });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <TextBox
          name={tr("المشكلة")}
          question={tr("من يعيشها، كم مرة، وكم تكلفه اليوم؟")}
          value={content.problem}
          onChange={(problem) => set({ problem })}
        />
        <TextBox
          name={tr("الحل")}
          question={tr("ماذا يفعل المشروع، خطوة بخطوة، من نظر الزبون؟")}
          value={content.solution}
          onChange={(solution) => set({ solution })}
        />
      </div>
      <fieldset className="rounded-2xl border bg-card p-4">
        <legend className="sr-only">{tr("نوع الابتكار")}</legend>
        <p className="font-bold" aria-hidden>
          {tr("نوع الابتكار")}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {INNOVATION_KINDS.map((k) => {
            const on = content.kinds.includes(k);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({ kinds: on ? content.kinds.filter((x) => x !== k) : [...content.kinds, k] })
                }
                className={cn(
                  "min-h-10 rounded-full border px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/10 font-semibold text-primary" : "hover:bg-muted",
                )}
              >
                {tr(INNOVATION_NAMES[k])}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <TextBox
          name={tr("ما الجديد مقارنة بالموجود")}
          question={tr("سمِّ أقرب حلين موجودين، وما الذي لا يفعلانه.")}
          value={content.difference}
          onChange={(difference) => set({ difference })}
        />
        <TextBox
          name={tr("إمكانية النمو")}
          question={tr("كيف تنتقل من ولاية إلى كل الولايات؟ ما الذي لا يتضاعف مع الزبائن؟")}
          value={content.growth}
          onChange={(growth) => set({ growth })}
        />
      </div>
      <ListBox
        title={tr("القيم المقترحة")}
        question={tr("ما الذي يربحه الزبون: وقت، مال، راحة، أمان؟")}
        ideas={content.values}
        onChange={(values) => set({ values })}
      />
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-bold">{tr("الفريق")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("لجنة الوسم تطلب مؤهلات الفريق وخبرته.")}
          </p>
        </div>
        <RowTable
          title={tr("الفريق")}
          rows={content.team}
          columns={[
            { kind: "text", key: "name", label: tr("الاسم") },
            { kind: "text", key: "skill", label: tr("التخصص والخبرة"), maxLength: 300 },
            { kind: "text", key: "role", label: tr("دوره في المشروع") },
          ]}
          blank={() => ({ name: "", skill: "", role: "" })}
          onChange={(team) => set({ team })}
          addLabel={tr("أضف عضواً")}
          max={12}
        />
      </section>
    </div>
  );
}

type Prototype = StudentWorks["prototype"];
export const PROTOTYPE_NAMES: Record<(typeof PROTOTYPE_STATES)[number], string> = {
  idea: "فكرة على الورق",
  drawing: "رسم أو تصميم",
  mockup: "مجسم أو واجهة دون وظائف",
  working: "يعمل في المخبر أو على الحاسوب",
  tested: "جرّبه مستعملون حقيقيون",
};

export function PrototypeEditor({
  content,
  onChange,
}: {
  content: Prototype;
  onChange: (content: Prototype) => void;
}) {
  const set = (patch: Partial<Prototype>) => onChange({ ...content, ...patch });
  const at = PROTOTYPE_STATES.indexOf(content.state as (typeof PROTOTYPE_STATES)[number]);
  return (
    <div className="space-y-4">
      <fieldset className="rounded-2xl border bg-card p-4">
        <legend className="sr-only">{tr("أين وصل النموذج؟")}</legend>
        <p className="font-bold" aria-hidden>
          {tr("أين وصل النموذج؟")}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-5">
          {PROTOTYPE_STATES.map((s, i) => (
            <button
              key={s}
              type="button"
              aria-pressed={content.state === s}
              onClick={() => set({ state: s })}
              className={cn(
                "min-h-12 rounded-xl border px-3 py-2 text-start text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                i <= at ? "border-primary bg-primary/10" : "hover:bg-muted",
                content.state === s && "font-semibold text-primary",
              )}
            >
              {tr(PROTOTYPE_NAMES[s])}
            </button>
          ))}
        </div>
      </fieldset>
      <TextBox
        name={tr("ما الذي يعمل اليوم")}
        question={tr("صفه كما لو كنت تعرضه على اللجنة: ما الذي تضغط عليه، وماذا يحدث؟")}
        value={content.description}
        onChange={(description) => set({ description })}
      />
      <section className="space-y-1.5 rounded-2xl border bg-card p-4">
        <Label htmlFor="prototype-link" className="font-bold">
          {tr("رابط النموذج أو الفيديو")}
        </Label>
        <div className="flex gap-2">
          <Input
            id="prototype-link"
            dir="ltr"
            type="url"
            maxLength={1000}
            placeholder="https://"
            value={content.link}
            onChange={(e) => set({ link: e.target.value })}
          />
          {/^https:\/\//.test(content.link) && (
            <a
              href={content.link}
              target="_blank"
              rel="noreferrer"
              aria-label={tr("افتح الرابط")}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border hover:bg-muted"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </section>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-bold">{tr("التجارب")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("ثلاث تجارب مع أشخاص لا تعرفهم أقوى من عشر صفحات.")}
          </p>
        </div>
        <RowTable
          title={tr("التجارب")}
          rows={content.tests}
          columns={[
            { kind: "text", key: "what", label: tr("ماذا جُرِّب") },
            { kind: "text", key: "who", label: tr("مع من") },
            { kind: "text", key: "result", label: tr("النتيجة"), maxLength: 1000 },
          ]}
          blank={() => ({ what: "", who: "", result: "" })}
          onChange={(tests) => set({ tests })}
          addLabel={tr("أضف تجربة")}
          max={40}
        />
      </section>
      <ListBox
        title={tr("ما بقي إنجازه")}
        question={tr("بالترتيب، الأهم أولاً.")}
        ideas={content.next}
        onChange={(next) => set({ next })}
        numbered
      />
    </div>
  );
}

type Patent = StudentWorks["patent"];
const BASES = [
  { name: "WIPO Patentscope", url: "https://patentscope.wipo.int" },
  { name: "Espacenet", url: "https://worldwide.espacenet.com" },
  { name: "Google Patents", url: "https://patents.google.com" },
  { name: "INAPI", url: "https://inapi.dz" },
];

export function PatentEditor({
  content,
  onChange,
}: {
  content: Patent;
  onChange: (content: Patent) => void;
}) {
  const set = (patch: Partial<Patent>) => onChange({ ...content, ...patch });
  const used = abstractLines(content.abstract);
  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-bold">{tr("البحث عن الأسبقية")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("ابحث بكلمات فرنسية وإنجليزية. سجّل أقرب ما وجدته، وما الفرق مع اختراعك.")}
          </p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {BASES.map((b) => (
              <a
                key={b.name}
                href={b.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-primary underline"
              >
                {b.name} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            ))}
          </p>
        </div>
        <RowTable
          title={tr("البحث عن الأسبقية")}
          rows={content.searches}
          columns={[
            { kind: "text", key: "base", label: tr("القاعدة") },
            { kind: "text", key: "words", label: tr("كلمات البحث") },
            { kind: "text", key: "found", label: tr("أقرب نتيجة ورقمها"), maxLength: 300 },
            { kind: "text", key: "difference", label: tr("الفرق مع اختراعي"), maxLength: 1000 },
          ]}
          blank={() => ({ base: "", words: "", found: "", difference: "" })}
          onChange={(searches) => set({ searches })}
          addLabel={tr("أضف نتيجة")}
          max={60}
        />
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-1.5 rounded-2xl border bg-card p-4">
          <Label htmlFor="patent-title" className="font-bold">
            {tr("عنوان الاختراع")}
          </Label>
          <p className="text-sm text-muted-foreground">
            {tr("يصف الاختراع تقنياً، دون اسم تجاري.")}
          </p>
          <Input
            id="patent-title"
            dir="auto"
            maxLength={300}
            value={content.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </section>
        <TextBox
          name={tr("المجال التقني")}
          question={tr("إلى أي مجال ينتمي؟ مثال: أجهزة الري بالتنقيط.")}
          value={content.field}
          onChange={(field) => set({ field })}
        />
      </div>
      <TextBox
        name={tr("حالة التقنية السابقة")}
        question={tr("كيف تُحل المشكلة اليوم، وما عيوب ذلك؟")}
        value={content.prior}
        onChange={(prior) => set({ prior })}
      />
      <TextBox
        name={tr("وصف الاختراع")}
        question={tr("بتفصيل يسمح لشخص من المهنة بصنعه. اذكر أرقام الرسوم إن وُجدت.")}
        value={content.solution}
        onChange={(solution) => set({ solution })}
      />
      <ListBox
        title={tr("المطالب")}
        question={tr(
          "هي ما تحميه البراءة. الأول عام ومستقل، وما بعده يضيف خاصية: «جهاز حسب المطلب 1، يتميز بـ…».",
        )}
        ideas={content.claims}
        onChange={(claims) => set({ claims })}
        numbered
      />
      <div>
        <TextBox
          name={tr("الملخص")}
          question={tr("خمسة عشر سطراً على الأكثر: المجال، المشكلة، الحل، الاستعمال.")}
          value={content.abstract}
          onChange={(abstract) => set({ abstract })}
        />
        <p
          role="status"
          className={cn(
            "mt-1.5 text-sm",
            used > ABSTRACT_MAX_LINES ? "font-semibold text-destructive" : "text-muted-foreground",
          )}
        >
          {used > ABSTRACT_MAX_LINES
            ? tr("حوالي {{v0}} سطراً: INAPI يقبل {{v1}} على الأكثر.", {
                v0: used,
                v1: ABSTRACT_MAX_LINES,
              })
            : tr("حوالي {{v0}} من {{v1}} سطراً", { v0: used, v1: ABSTRACT_MAX_LINES })}
        </p>
      </div>
      <ListBox
        title={tr("قائمة الرسوم")}
        question={tr("كل رسم في سطر: رقمه وما يظهر فيه.")}
        ideas={content.drawings}
        onChange={(drawings) => set({ drawings })}
        numbered
      />
    </div>
  );
}
