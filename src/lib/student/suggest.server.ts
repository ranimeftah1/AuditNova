import { z } from "zod";
import type { Memo } from "@/lib/cde.functions";
import { askAssistant } from "@/lib/assistant.server";
import type { StudentWorks } from "@/lib/student/works";

/**
 * Leads for the empty boxes: questions, hypotheses, angles. The student writes the
 * memo; the assistant never writes a paragraph meant to be handed in as it is.
 */

const lead = z.string().max(600);
const leads = z.array(lead).min(1).max(6);

const answers = {
  research: z.object({
    question: lead,
    subQuestions: leads,
    hypotheses: leads,
    goals: leads,
    method: lead,
    field: lead,
    chapters: z.array(z.string().max(200)).min(2).max(8),
  }),
  innovation: z.object({
    problem: lead,
    solution: lead,
    difference: lead,
    values: leads,
    growth: lead,
  }),
};

const SILENT = "لم يجب المساعد الآن. ما كتبته محفوظ: أكمل بيدك أو حاول بعد قليل.";

const RULES = `قواعد:
- اكتب بعربية واضحة وبسيطة، وخاصة بهذا العمل لا بكلام عام.
- أعطِ خيوطاً قصيرة ينطلق منها الطالب، لا فقرات جاهزة للتسليم.
- لا تخترع إحصاءات ولا مراجع ولا أسماء باحثين أو شركات. إذا احتاج الأمر رقماً أو مصدراً، فاكتب أين يبحث عنه (المكتبة الجامعية، ASJP، الديوان الوطني للإحصائيات، المركز الوطني للسجل التجاري، استبيان).
- لا تستعمل رموز التنسيق مثل النجوم أو الشرطات.`;

export async function suggestWork(
  tool: "research" | "innovation",
  works: StudentWorks,
  memo: Memo,
): Promise<Partial<StudentWorks["research"]> | Partial<StudentWorks["innovation"]>> {
  const { title, summary } = memo.project;
  if (title.trim().length < 2) throw new Error("اكتب عنوان العمل وفكرته أولاً (سطران يكفيان)");
  const known = JSON.stringify(works[tool]).slice(0, 5000);

  if (tool === "research") {
    const a = await askAssistant(
      "research plan",
      answers.research,
      `أنت أستاذ جامعي في الجزائر تساعد طالباً على رسم خطة مذكرته.
العنوان: ${title}
الفكرة: ${summary || "—"}
ما كتبه الطالب إلى الآن: ${known}
اقترح: إشكالية في سؤال واحد، أسئلة فرعية، فرضيات قابلة للاختبار، أهدافاً، المنهج المناسب ولماذا، ميدان الدراسة الممكن، وعناوين الفصول.
${RULES}`,
    );
    if (!a) throw new Error(SILENT);
    return {
      ...a,
      chapters: a.chapters.map((t) => ({ title: t, due: "", state: "todo" as const })),
    };
  }
  const a = await askAssistant(
    "innovation chapter",
    answers.innovation,
    `أنت مرافق في حاضنة أعمال جامعية في الجزائر تساعد فريقاً على توضيح الابتكار في مشروعه.
المشروع: ${title}
الفكرة: ${summary || "—"}
ما كتبه الفريق إلى الآن: ${known}
اقترح: المشكلة كما يعيشها الزبون، الحل، ما الجديد مقارنة بالموجود، القيم المقترحة، وكيف يمكن أن ينمو المشروع.
${RULES}`,
  );
  if (!a) throw new Error(SILENT);
  return a;
}
