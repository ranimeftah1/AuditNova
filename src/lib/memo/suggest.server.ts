import { generateObject } from "ai";
import { z } from "zod";
import { resolveChatModel } from "@/lib/ai-model.server";
import { bmcBlockIds } from "@/lib/bmc";
import { memoSchemas, type MemoContent, type MemoPart } from "@/lib/memo/content";

/** Suggestions for one part of the memo. Nothing is saved here: the page fills empty boxes only. */

const ideas = z.array(z.string()).min(2).max(6);
const amount = z.number().min(0);

const answers = {
  market: z.object({
    size: z.string(),
    demand: z.string(),
    target: z.string(),
    channels: z.string(),
    competitors: z
      .array(z.object({ name: z.string(), strengths: z.string(), weaknesses: z.string() }))
      .max(6),
  }),
  swot: z.object({ strengths: ideas, weaknesses: ideas, opportunities: ideas, threats: ideas }),
  bmc: z.object(
    Object.fromEntries(bmcBlockIds.map((id) => [id, ideas])) as Record<
      (typeof bmcBlockIds)[number],
      typeof ideas
    >,
  ),
  technical: z.object({
    people: z.array(z.object({ role: z.string(), count: amount })).max(10),
    equipment: z.array(z.object({ name: z.string(), qty: amount, price: amount })).max(12),
    process: z.array(z.string()).max(10),
    schedule: z
      .array(z.object({ task: z.string(), start: z.number().int(), months: z.number().int() }))
      .max(10),
    location: z.string(),
  }),
  costs: z.object({
    investments: z.array(z.object({ label: z.string(), amount })).max(12),
    monthly: z.array(z.object({ label: z.string(), amount })).max(12),
    revenue: z.array(z.object({ label: z.string(), qty: amount, price: amount })).max(8),
  }),
} as const;

const TASKS: Record<MemoPart, string> = {
  market:
    "اكتب دراسة سوق مختصرة: حجم السوق، العرض والطلب، الفئة المستهدفة، قنوات التوزيع (فقرة قصيرة لكل واحدة)، وجدول منافسين بأنواعهم.",
  swot: "اكتب تحليل SWOT: نقاط القوة والضعف (داخلية)، والفرص والتهديدات (خارجية). كل نقطة جملة واحدة قصيرة.",
  bmc: "املأ نموذج العمل التجاري BMC بخاناته التسع. كل فكرة جملة قصيرة لا تتجاوز عشر كلمات.",
  technical:
    "اكتب الدراسة التقنية: العمال وعددهم، المعدات وعددها وسعر الوحدة، خطوات العمل بالترتيب، رزنامة الانطلاق (المهمة، شهر البداية من 1، مدتها بالأشهر)، ووصف الموقع.",
  costs:
    "قدّر بنود الاستثمار، والمصاريف الشهرية، والمبيعات الشهرية (المنتج، الكمية في الشهر، سعر الوحدة).",
};

const clip = (value: unknown): unknown =>
  typeof value === "string"
    ? value.trim()
    : Array.isArray(value)
      ? value.map(clip)
      : value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clip(v)]))
        : value;

export async function suggestPart<K extends MemoPart>(
  part: K,
  project: { title: string; summary: string },
  /** What the other parts already say, so the memo agrees with itself. */
  known: Record<string, unknown> = {},
): Promise<MemoContent[K]> {
  const { model } = resolveChatModel();
  const { object } = await generateObject({
    model,
    schema: answers[part] as z.ZodType,
    abortSignal: AbortSignal.timeout(45_000),
    prompt: `أنت مرافق مشاريع في الجزائر تساعد حامل مشروع على كتابة مذكرته.
${TASKS[part]}

عنوان المشروع: ${project.title}
وصف المشروع: ${project.summary}
ما كُتب في بقية المذكرة (للانسجام معه): ${JSON.stringify(known).slice(0, 6000)}

قواعد:
- اكتب بعربية واضحة وبسيطة، وخاصة بهذا المشروع لا بكلام عام.
- المبالغ بالدينار الجزائري، وهي تقديرات.
- لا تخترع إحصاءات رسمية ولا أسماء شركات. إذا احتاج الأمر رقماً لا تعرفه، فاكتب أين يبحث عنه صاحب المشروع (الديوان الوطني للإحصائيات، المركز الوطني للسجل التجاري، غرفة التجارة، استبيان).
- لا تستعمل رموز التنسيق مثل النجوم أو الشرطات.`,
  });
  return memoSchemas[part].parse(clip(object)) as MemoContent[K];
}
