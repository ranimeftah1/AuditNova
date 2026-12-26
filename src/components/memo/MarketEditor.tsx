import { GrowText } from "@/components/memo/GrowText";
import { RowTable } from "@/components/memo/RowTable";
import type { MemoContent } from "@/lib/memo/content";
import { tr } from "@/lib/tr";

type Market = MemoContent["market"];

const BOXES: { id: "size" | "demand" | "target" | "channels"; name: string; question: string }[] = [
  {
    id: "size",
    name: "حجم السوق",
    question: "كم من زبون محتمل في منطقتك، وكم ينفق في السنة؟ اذكر مصدر الرقم.",
  },
  {
    id: "demand",
    name: "العرض والطلب",
    question: "هل الطلب أكبر من المعروض؟ متى يزيد ومتى ينقص؟",
  },
  {
    id: "target",
    name: "الفئة المستهدفة",
    question: "من هم أول الزبائن الذين ستذهب إليهم؟ أين يسكنون وماذا يهمهم؟",
  },
  {
    id: "channels",
    name: "قنوات التوزيع",
    question: "كيف يصل المنتج إلى الزبون: محل، توصيل، موزّع، إنترنت؟",
  },
];

export function TextBox({
  name,
  question,
  value,
  onChange,
}: {
  name: string;
  question: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex cursor-text flex-col rounded-2xl border bg-card p-4 focus-within:ring-2 focus-within:ring-ring">
      <span className="font-bold">{name}</span>
      <span className="mt-0.5 text-sm text-muted-foreground">{question}</span>
      <GrowText
        aria-label={name}
        boxClassName="mt-3 min-h-24 flex-1 leading-relaxed"
        maxLength={6000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function MarketEditor({
  content,
  onChange,
}: {
  content: Market;
  onChange: (content: Market) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-2">
        {BOXES.map((b) => (
          <TextBox
            key={b.id}
            name={tr(b.name)}
            question={tr(b.question)}
            value={content[b.id]}
            onChange={(value) => onChange({ ...content, [b.id]: value })}
          />
        ))}
      </div>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <div>
          <h2 className="font-bold">{tr("المنافسون")}</h2>
          <p className="text-sm text-muted-foreground">
            {tr("ثلاثة أسماء تكفي للبداية. ما ينقصهم هو مكانك في السوق.")}
          </p>
        </div>
        <RowTable
          title={tr("المنافسون")}
          rows={content.competitors}
          columns={[
            { kind: "text", key: "name", label: tr("المنافس") },
            { kind: "text", key: "strengths", label: tr("ما يتقنه") },
            { kind: "text", key: "weaknesses", label: tr("ما ينقصه") },
          ]}
          blank={() => ({ name: "", strengths: "", weaknesses: "" })}
          onChange={(competitors) => onChange({ ...content, competitors })}
          addLabel={tr("أضف منافساً")}
          max={30}
        />
      </section>
    </div>
  );
}
