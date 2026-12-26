import type { MemoChapter } from "@/lib/memo/content";
import type { StudentTool } from "@/lib/student/works";

/**
 * The four ways to finish a degree, and the steps of each one.
 *
 * Texts are in Arabic here and shown through `tr()`. The ids are saved in
 * `student_journeys.steps_done`: never rename one that is already online.
 *
 * Sources: decision 1275 (27 Sept 2022) amended by decision 008 (23 Feb 2025);
 * decision 1082 (27 Dec 2020) on plagiarism; executive decree 20-254 on labels;
 * INAPI's filing page; NESDA's registration page.
 */

export const GRAD_PATHS = ["academic", "micro", "startup", "patent"] as const;
export type GradPath = (typeof GRAD_PATHS)[number];

export type Step = {
  id: string;
  title: string;
  detail: string;
  /** The page where it is done; the step is then ticked by itself once that work is full. */
  chapter?: MemoChapter;
  tool?: StudentTool;
  /** Ticked by itself when a supervisor has accepted. */
  supervisor?: boolean;
  /** The step that turns the student account into a company account. */
  start?: boolean;
  site?: { name: string; url: string };
  papers?: string[];
};

export type Stage = { title: string; steps: Step[] };

export type PathInfo = {
  name: string;
  /** Who it suits, in one sentence. */
  fits: string;
  /** Who accompanies the student at the university. */
  guide: string;
  /** What the student ends up with. */
  result: string;
  stages: Stage[];
};

const rehearse = (id: string): Step => ({
  id,
  title: "تدرّب على العرض بالوقت",
  detail: "مرتان على الأقل، والثانية أمام شخص لا يعرف موضوعك.",
  tool: undefined,
});
const register1275 = (id: string): Step => ({
  id,
  title: "سجّل مشروعك في جامعتك",
  detail:
    "المسار هو «شهادة جامعية – مشروع مؤسسة اقتصادية» (القرار 1275 المعدّل بالقرار 008). كل جامعة تحدد آخر أجل: اكتبه في بطاقتك.",
});
const supervisorStep = (id: string): Step => ({
  id,
  title: "ادعُ الأستاذ المشرف إلى ملفك",
  detail: "يقرأ عملك من حسابه ويترك ملاحظة على كل جزء. لا يراه أحد غيره.",
  supervisor: true,
});

export const PATHS: Record<GradPath, PathInfo> = {
  academic: {
    name: "مسار أكاديمي",
    fits: "موضوع تريد تعميقه أو دراسة ميدانية تنجزها.",
    guide: "الأستاذ المشرف والقسم",
    result: "مذكرة تخرج",
    stages: [
      {
        title: "التحضير",
        steps: [
          {
            id: "a_question",
            title: "اكتب الإشكالية وخطة البحث",
            detail: "سؤال واحد واضح، تستطيع الوصول إلى المعطيات التي تجيب عنه.",
            tool: "research",
          },
          supervisorStep("a_supervisor"),
          {
            id: "a_register",
            title: "سجّل الموضوع في القسم",
            detail: "اطلب الاستمارة من إدارة القسم، واكتب آخر أجل في بطاقتك.",
          },
        ],
      },
      {
        title: "البحث والكتابة",
        steps: [
          {
            id: "a_references",
            title: "سجّل المراجع وأنت تقرأ",
            detail: "تُرتَّب قائمة المراجع وحدها، ولا تضيع عليك صفحة في آخر أسبوع.",
            tool: "references",
          },
          {
            id: "a_data",
            title: "اجمع معطيات الدراسة",
            detail:
              "استبيان أو مقابلات أو وثائق مؤسسة. خذ موافقة المؤسسة كتابياً قبل ذكر اسمها أو أرقامها.",
          },
          {
            id: "a_write",
            title: "اكتب الفصول وأرسلها واحداً بعد الآخر",
            detail: "لا تنتظر نهاية المذكرة لتطلب رأي المشرف.",
          },
        ],
      },
      {
        title: "قبل الإيداع",
        steps: [
          {
            id: "a_quotes",
            title: "راجع كل اقتباس ومصدره",
            detail:
              "القرار 1082 المتعلق بالسرقة العلمية يشمل نقل فكرة أو فقرة دون ذكر صاحبها، وقد يؤدي إلى إلغاء المناقشة.",
          },
          {
            id: "a_honour",
            title: "وقّع التصريح الشرفي بالنزاهة العلمية",
            detail: "نموذجه عند إدارة القسم، ويوضع مع المذكرة.",
          },
          {
            id: "a_layout",
            title: "اضبط الشكل حسب دليل كليتك",
            detail: "الواجهة، الهوامش، ترقيم الصفحات والجداول.",
          },
        ],
      },
      {
        title: "المناقشة",
        steps: [
          {
            id: "a_defense",
            title: "حضّر العرض وأجوبة اللجنة",
            detail: "المنصة تبني الشرائح مما كتبته، وأنت تعدّلها.",
            tool: "defense",
          },
          rehearse("a_rehearse"),
          {
            id: "a_final",
            title: "أودع النسخة النهائية بعد التصحيح",
            detail: "بعد إدخال ملاحظات اللجنة.",
          },
        ],
      },
    ],
  },
  micro: {
    name: "مؤسسة مصغّرة",
    fits: "نشاط له زبائن في منطقتك، حتى لو لم يكن جديداً.",
    guide: "مركز تطوير المقاولاتية (CDE)",
    result: "شهادتك الجامعية وشهادة مشروع مؤسسة اقتصادية",
    stages: [
      {
        title: "التسجيل والتكوين",
        steps: [
          register1275("m_register"),
          {
            id: "m_cde",
            title: "تابع تكوين مركز تطوير المقاولاتية",
            detail: "احتفظ بشهادة التكوين: تطلبها وكالة NESDA بعد التخرج.",
            site: { name: "NESDA", url: "https://www.nesda.dz" },
          },
          supervisorStep("m_supervisor"),
        ],
      },
      {
        title: "المذكرة",
        steps: [
          {
            id: "m_market",
            title: "دراسة السوق",
            detail: "كم زبوناً، كم ينفق، ومن يبيع له اليوم.",
            chapter: "market",
          },
          {
            id: "m_swot",
            title: "تحليل SWOT",
            detail: "ما يقويك وما يضعفك، وما يأتي من خارج المشروع.",
            chapter: "swot",
          },
          {
            id: "m_bmc",
            title: "نموذج العمل BMC",
            detail: "المشروع كله في صفحة واحدة.",
            chapter: "bmc",
          },
          {
            id: "m_technical",
            title: "الدراسة التقنية",
            detail: "المحل والمعدات والعمال ورزنامة الانطلاق.",
            chapter: "technical",
          },
          {
            id: "m_costs",
            title: "التكاليف والإيرادات",
            detail: "كم تحتاج لتبدأ، وماذا يبقى كل شهر.",
            chapter: "costs",
          },
          {
            id: "m_financial",
            title: "الخطة المالية لخمس سنوات",
            detail: "النتيجة كل سنة ونقطة التعادل.",
            chapter: "financial",
          },
        ],
      },
      {
        title: "المناقشة",
        steps: [
          {
            id: "m_defense",
            title: "حضّر العرض وأجوبة اللجنة",
            detail: "المنصة تبني الشرائح مما كتبته، وأنت تعدّلها.",
            tool: "defense",
          },
          rehearse("m_rehearse"),
        ],
      },
      {
        title: "بعد التخرج",
        steps: [
          {
            id: "m_nesda",
            title: "أودع ملف التمويل لدى NESDA",
            detail:
              "قيمة المشروع لا تتجاوز 10 ملايين دينار. التسجيل على موقع الوكالة بعد شهادة CDE.",
            site: { name: "NESDA", url: "https://myproject.nesda.dz" },
            papers: [
              "بطاقة التعريف البيومترية، الوجهان",
              "الشهادة الجامعية",
              "شهادة التكوين من مركز تطوير المقاولاتية",
              "الدراسة التقنية الاقتصادية: اطبعها من ملفك هنا",
            ],
          },
          {
            id: "m_start",
            title: "حوّل حسابك إلى حساب مؤسسة",
            detail: "مذكرتك تنتقل معك، وتُفتح لك الفواتير والتصريحات والمحاسب.",
            start: true,
          },
        ],
      },
    ],
  },
  startup: {
    name: "مؤسسة ناشئة",
    fits: "فكرة جديدة يمكن أن تكبر بسرعة خارج منطقتك.",
    guide: "حاضنة أعمال الجامعة",
    result: "شهادتك الجامعية وشهادة مشروع مؤسسة اقتصادية",
    stages: [
      {
        title: "التسجيل والفريق",
        steps: [
          register1275("s_register"),
          {
            id: "s_team",
            title: "كوّن الفريق",
            detail:
              "من طالبين إلى ستة عادةً، من تخصصات تكمل بعضها. اسأل حاضنة جامعتك عن العدد المقبول.",
          },
          supervisorStep("s_supervisor"),
        ],
      },
      {
        title: "ملف المشروع",
        steps: [
          {
            id: "s_innovation",
            title: "الجوانب الابتكارية",
            detail: "المشكلة، الحل، وما الجديد مقارنة بالموجود.",
            tool: "innovation",
          },
          {
            id: "s_market",
            title: "التحليل الاستراتيجي للسوق",
            detail: "القطاع، المنافسون، وكيف تصل إلى الزبون.",
            chapter: "market",
          },
          {
            id: "s_bmc",
            title: "نموذج العمل BMC",
            detail: "كيف يخلق المشروع قيمة وكيف يربح.",
            chapter: "bmc",
          },
          {
            id: "s_technical",
            title: "خطة الإنتاج والتنظيم",
            detail: "خطوات الإنتاج، التموين، اليد العاملة، الشركاء.",
            chapter: "technical",
          },
          {
            id: "s_costs",
            title: "التكاليف والإيرادات",
            detail: "كم تحتاج لتبدأ، وماذا يبقى كل شهر.",
            chapter: "costs",
          },
          {
            id: "s_financial",
            title: "الخطة المالية لخمس سنوات",
            detail: "النتيجة كل سنة ونقطة التعادل.",
            chapter: "financial",
          },
          {
            id: "s_prototype",
            title: "النموذج الأولي",
            detail: "ما الذي يعمل اليوم، من جرّبه، وماذا قال.",
            tool: "prototype",
          },
        ],
      },
      {
        title: "الوسم والمناقشة",
        steps: [
          {
            id: "s_label",
            title: "اطلب وسم «مشروع مبتكر»",
            detail:
              "يُطلب على بوابة startup.dz باسم الأشخاص، قبل إنشاء الشركة (المرسوم التنفيذي 20-254).",
            site: { name: "startup.dz", url: "https://startup.dz" },
            papers: [
              "عرض عن المشروع وجوانب الابتكار فيه",
              "ما يثبت إمكانية نمو قوية: نموذج العمل والخطة المالية",
              "مؤهلات الفريق وخبرته",
              "شهادات الملكية الفكرية والجوائز، إن وُجدت",
            ],
          },
          {
            id: "s_defense",
            title: "حضّر العرض وأجوبة اللجنة",
            detail: "المنصة تبني الشرائح مما كتبته، وأنت تعدّلها.",
            tool: "defense",
          },
          rehearse("s_rehearse"),
        ],
      },
      {
        title: "بعد التخرج",
        steps: [
          {
            id: "s_start",
            title: "حوّل حسابك إلى حساب مؤسسة",
            detail: "ملفك ينتقل معك، ويمكنك عرضه على المستثمرين.",
            start: true,
          },
        ],
      },
    ],
  },
  patent: {
    name: "براءة اختراع",
    fits: "جهاز أو تركيبة أو طريقة صنع جديدة يمكن أن ينسخها غيرك.",
    guide: "مركز الدعم التكنولوجي والابتكار (CATI)",
    result: "شهادتك الجامعية وملف براءة مودع لدى INAPI",
    stages: [
      {
        title: "قبل كل شيء",
        steps: [
          {
            id: "p_secret",
            title: "لا تنشر تفاصيل اختراعك قبل الإيداع",
            detail:
              "النشر أو العرض العلني قد يُسقط شرط الجدة. اطلب تعهداً بالسرية ممن تطلعه على التفاصيل.",
          },
          register1275("p_register"),
          supervisorStep("p_supervisor"),
        ],
      },
      {
        title: "ملف البراءة",
        steps: [
          {
            id: "p_file",
            title: "ابحث عن الأسبقية واكتب ملف البراءة",
            detail:
              "سجّل ما وجدته في قواعد البراءات، ثم اكتب الوصف والمطالب والملخص. البحث الرسمي في INAPI يكلف 2\u00a0400 دج لكل موضوع.",
            tool: "patent",
            site: { name: "WIPO Patentscope", url: "https://patentscope.wipo.int" },
          },
          {
            id: "p_prototype",
            title: "النموذج الأولي",
            detail: "ما الذي يعمل اليوم، وما نتائج التجارب.",
            tool: "prototype",
          },
          {
            id: "p_bmc",
            title: "نموذج العمل BMC",
            detail: "من يشتري الاختراع أو يستعمله، وكيف يصل إليه.",
            chapter: "bmc",
          },
        ],
      },
      {
        title: "الإيداع والمناقشة",
        steps: [
          {
            id: "p_french",
            title: "ترجم الوصف إلى الفرنسية",
            detail: "يُطلب نسختان مترجمتان مع النص العربي.",
          },
          {
            id: "p_inapi",
            title: "أودع الطلب لدى INAPI",
            detail: "افتح حساباً على الموقع، ثم سلّم الملف في الجزائر العاصمة أو أقرب ملحقة.",
            site: { name: "INAPI", url: "https://inapi.dz/patentFilingInfo" },
            papers: [
              "استمارة الإيداع، 4 نسخ موقّعة",
              "الوصف والمطالب بالعربية، مع نسختين بالفرنسية",
              "الملخص، 15 سطراً كحد أقصى",
              "الرسوم إذا كانت لازمة لفهم الاختراع، نسختان",
              "وصل دفع الرسوم",
            ],
          },
          {
            id: "p_defense",
            title: "حضّر العرض وأجوبة اللجنة",
            detail: "خذ معك ما يثبت الإيداع: اللجنة تسأل عنه.",
            tool: "defense",
          },
          rehearse("p_rehearse"),
        ],
      },
      {
        title: "بعد التخرج",
        steps: [
          {
            id: "p_start",
            title: "حوّل حسابك إلى حساب مؤسسة",
            detail: "إذا أردت استغلال الاختراع بنفسك.",
            start: true,
          },
        ],
      },
    ],
  },
};

export const stepsOf = (path: GradPath): Step[] => PATHS[path].stages.flatMap((s) => s.steps);

/** The memo chapters and the tools a path uses, in order. */
export const chaptersOf = (path: GradPath): MemoChapter[] =>
  stepsOf(path).flatMap((s) => (s.chapter ? [s.chapter] : []));
export const toolsOf = (path: GradPath): StudentTool[] =>
  stepsOf(path).flatMap((s) => (s.tool ? [s.tool] : []));

export type Answer = "yes" | "no";
/** The questions that help choose, asked one after the other. */
export const CHOICE_QUESTIONS = {
  sell: "هل عندك فكرة منتج أو خدمة تريد بيعها؟",
  fresh: "هل فيها شيء جديد لا يوجد في السوق الجزائرية؟",
  copy: "هل الجديد جهاز أو تركيبة أو طريقة صنع يمكن أن ينسخها غيرك؟",
  grow: "هل يمكن أن تخدم زبائن في كل الولايات دون أن تكبر مصاريفك بنفس السرعة؟",
} as const;
export type ChoiceQuestion = keyof typeof CHOICE_QUESTIONS;

/** Either the next question, or the path the answers point to and why. */
export function guidePath(
  answers: Partial<Record<ChoiceQuestion, Answer>>,
): { ask: ChoiceQuestion } | { path: GradPath; why: string } {
  if (!answers.sell) return { ask: "sell" };
  if (answers.sell === "no") {
    return { path: "academic", why: "لا يوجد مشروع للبيع: مذكرة بحث تناسبك أكثر." };
  }
  if (!answers.fresh) return { ask: "fresh" };
  if (answers.fresh === "no") {
    return { path: "micro", why: "نشاط معروف له زبائن: هذا هو مجال المؤسسة المصغّرة." };
  }
  if (!answers.copy) return { ask: "copy" };
  if (answers.copy === "yes") {
    return { path: "patent", why: "ما يمكن نسخه يُحمى أولاً، ثم تبني المؤسسة عليه." };
  }
  if (!answers.grow) return { ask: "grow" };
  return answers.grow === "yes"
    ? { path: "startup", why: "فكرة جديدة وتكبر بسرعة: هذا تعريف المؤسسة الناشئة." }
    : { path: "micro", why: "فكرة جديدة لكن نموها محلي: ابدأ بمؤسسة مصغّرة." };
}
