import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import type { AccountType } from "@/lib/account-types";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/features")({
  head: () => ({
    meta: [
      { title: "Features — AuditNova" },
      {
        name: "description",
        content:
          "Invoices, payslips, G50 and SCF journal for Algerian companies and their accountants; project files, exercises and courses for students; deal evaluation for investors.",
      },
      { property: "og:title", content: "Features — AuditNova" },
      {
        property: "og:description",
        content: "What each account does on AuditNova, tool by tool.",
      },
    ],
    links: [{ rel: "canonical", href: "/features" }],
  }),
  component: FeaturesPage,
});

type Group = {
  title: string;
  who: string;
  as?: AccountType;
  action?: string;
  tools: [string, string][];
};

/** Only what works today: a tool is written here when its page is open to members. */
const GROUPS: Group[] = [
  {
    title: "الفواتير والجباية والمحاسبة",
    who: "للمؤسسة ولمحاسبها، على نفس الملف.",
    as: "enterprise",
    action: "افتح حساب مؤسسة",
    tools: [
      [
        "الفواتير",
        "بكل بيانات المرسوم 05-468، مع من دفع ومن تأخر ورسالة التذكير. قيدها يُكتب وحده.",
      ],
      [
        "فاتورة من صورة",
        "صوّر الورقة أو اختر PDF، فتتعبأ الخانات ويُقارن المجموع. أنت تراجع وتحفظ، والصورة لا تبقى عندنا.",
      ],
      ["كشوف الأجور", "CNAS وIRG حسب السلم الحالي. تُنسخ من شهر إلى شهر، ومعها دفتر الأجور Excel."],
      [
        "تصريح G50",
        "كل شهر أو كل ثلاثة أشهر حسب نظامك، ومعه تسبيقات IBS في وقتها. ما يحضّره المحاسب ينتظر موافقتك.",
      ],
      [
        "مراجعة قبل الإيداع",
        "مورّد بلا NIF، فاتورة مكررة، رقم ناقص، TVA منسية: تراها قبل أن تراها الإدارة. ومعها جدول المورّدين.",
      ],
      [
        "المحاسبة SCF",
        "اليومية ودفتر الأستاذ والميزان والنتيجة والميزانية، وإقفال كل شهر، وتصدير Excel.",
      ],
      [
        "التثبيتات والاهتلاك",
        "السيارات والآلات والحواسيب: ما تحمله كل سنة من ثمنها وما بقي، وقيد آخر السنة جاهز.",
      ],
      [
        "ملف المراقبة الجبائية",
        "نسخة القيود الرقمية التي يطلبها المفتش منذ 2027، وأشهر مختومة، وسجل يقول من غيّر ماذا.",
      ],
      ["الضريبة السنوية", "من نتيجة المحاسبة إلى الربح الخاضع، وIBS، وما بقي منها."],
      [
        "الضريبة الجزافية IFU",
        "رقم أعمالك أمام السقف، وحساب G12 وG12 bis، وسجلّا المشتريات والمبيعات.",
      ],
      ["الآجال", "ما يجب التصريح به ومتى، حسب بطاقة مؤسستك. وتضيفها إلى تقويم هاتفك."],
      [
        "عمل المحاسب",
        "ملف كل زبون من حسابه، وآجال كل زبائنه في قائمة واحدة. والزبون يرى كل تغيير ويوافق على كل تصريح.",
      ],
      ["المكتبة القانونية", "قواعد 2027 بكلمات بسيطة، ومرجع كل قاعدة تحتها."],
    ],
  },
  {
    title: "المشروع والتخرج",
    who: "للمؤسسة الناشئة والمصغّرة وللطالب الذي يحضّر مشروعه.",
    as: "academic",
    action: "افتح حساب طالب",
    tools: [
      ["مسار التخرج", "بحث، مؤسسة مصغّرة، مؤسسة ناشئة أو براءة اختراع: لكل مسار خطواته ووثائقه."],
      ["المذكرة ونموذج العمل", "ستة أجزاء تُكتب وتُحسب وتُطبع بغلافها."],
      ["الخطة المالية لخمس سنوات", "حساب النتائج والتدفقات ونقطة التعادل من فرضياتك."],
      ["عرض المناقشة", "شرائح تُملأ من ملفك، وتُصدَّر إلى PowerPoint."],
    ],
  },
  {
    title: "الدراسة",
    who: "للطلبة والأساتذة.",
    tools: [
      ["التمارين", "فواتير وأجور وضرائب ومالية، بأرقام جديدة كل مرة وحل مفصّل."],
      ["المؤسسة التدريبية", "محاسبة شهر كامل بالأدوات الحقيقية، ووثائق عليها علامة «تدريب»."],
      ["الدورات والاختبارات", "ينشرها الأستاذ، ويقبل طلبته، وتُحفظ النتائج والشهادات."],
      ["الإشراف على المذكرات", "يقرأ الأستاذ كل جزء ويترك ملاحظته عليه."],
    ],
  },
  {
    title: "الاستثمار",
    who: "للمستثمر وللمؤسسة التي تبحث عن تمويل.",
    as: "investor",
    action: "افتح حساب مستثمر",
    tools: [
      ["اكتشاف الفرص", "المؤسسات التي اختارت أن تنشر ملفها، وليس غيرها."],
      ["التقييم والمقارنة", "خمسة محاور بنفس السلم، وفرصتان أو أكثر جنباً إلى جنب."],
      ["العناية الواجبة", "قائمة وثائق تطلبها من المؤسسة وترى ما وصل وما ينقص."],
      ["المحفظة", "المبالغ والحصص والنتائج الدورية لكل استثمار."],
    ],
  },
  {
    title: "العمل معاً",
    who: "لكل الأعضاء.",
    tools: [
      ["مجتمع أوديتنوفا", "أسئلة ومنشورات واستطلاعات بين كل الفئات."],
      ["الغرف", "اجتماع بالصوت والكتابة حول ملف، ومعه القرارات والمحضر."],
      ["الرسائل والمستندات", "تراسل من تعمل معه، وتشارك الوثيقة مع من تختار فقط."],
      [
        "المساعد الذكي",
        "يجيب عن أسئلة المحاسبة والجباية ويذكر المرجع، وعن أرقام مؤسستك إذا أرفقتها. وقد يخطئ، فراجعه.",
      ],
    ],
  },
];

function FeaturesPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="container mx-auto flex-1 px-4 py-14">
        <div className="max-w-2xl">
          <h1 className="text-4xl font-bold md:text-5xl">{tr("كل ما في المنصة")}</h1>
          <p className="mt-3 text-lg text-muted-foreground">
            {tr("أدوات مرتبة حسب من يستعملها. كل ما هو مكتوب هنا يعمل اليوم.")}
          </p>
        </div>
        <div className="mt-10">
          {GROUPS.map((g) => (
            <section
              key={g.title}
              className="grid gap-6 border-t py-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12"
            >
              <div>
                <h2 className="text-2xl font-bold">{tr(g.title)}</h2>
                <p className="mt-1 text-muted-foreground">{tr(g.who)}</p>
                {g.action && (
                  <Button asChild variant="outline" className="mt-4">
                    <Link to="/auth" search={{ mode: "signup", as: g.as }}>
                      {tr(g.action)}
                    </Link>
                  </Button>
                )}
              </div>
              <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
                {g.tools.map(([name, what]) => (
                  <div key={name}>
                    <dt className="font-semibold">{tr(name)}</dt>
                    <dd className="mt-1 text-muted-foreground">{tr(what)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <Button asChild size="lg">
          <Link to="/auth" search={{ mode: "signup" }}>
            {t("landing.ctaStart")}
          </Link>
        </Button>
      </main>
      <SiteFooter />
    </div>
  );
}
