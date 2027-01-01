/**
 * The rules the tools apply, in plain words and with their reference. The library
 * shows them, and the assistant receives the same text, so both say the same thing.
 * A summary, not the law: an amount that could not be checked is not written.
 */

/** When these texts were last read against the law. */
export const RULES_CHECKED = "2027-01";

export const RULE_TOPICS = ["tva", "profit", "ifu", "wages", "invoices", "books"] as const;
export type RuleTopic = (typeof RULE_TOPICS)[number];
export const TOPIC_NAMES: Record<RuleTopic, string> = {
  tva: "TVA وG50",
  profit: "الضريبة على الأرباح",
  ifu: "الضريبة الجزافية",
  wages: "الأجور والضمان الاجتماعي",
  invoices: "الفواتير والدفع",
  books: "المحاسبة والحسابات السنوية",
};

export type Rule = {
  id: string;
  topic: RuleTopic;
  title: string;
  text: string;
  ref: string;
  /** The page that applies the rule. */
  to?: string;
  /** Words people search with, besides those of the text. */
  words: string;
};

export const RULES: Rule[] = [
  {
    id: "tva",
    topic: "tva",
    title: "نسب TVA واسترجاعها",
    text: "النسبة العادية 19% والمخفضة 9%. تدفع الفرق بين TVA مبيعاتك وTVA مشترياتك. إذا كانت المشتريات أكبر، يُرحَّل الرصيد إلى الشهر التالي.",
    ref: "CTCA 21، 23",
    to: "/dashboard/g50",
    words: "taxe valeur ajoutée vat القيمة المضافة déductible collectée précompte",
  },
  {
    id: "tva-right",
    topic: "tva",
    title: "متى تُخصم TVA المشتريات",
    text: "تحتاج فاتورة كاملة البيانات، وجدولاً بالمورّدين مع التصريح: لكل فاتورة NIF المورّد واسمه وعنوانه وسجله وتاريخها ومبلغها وTVA المخصومة. لا تُخصم TVA فاتورة تتجاوز 1 000 000 دج مع الرسم مدفوعة نقداً، إلا إذا دُفع المبلغ في حساب المورّد البنكي أو البريدي. TVA التي نسيتها تُخصم في سطر منفصل حتى تصريح ديسمبر، أو الثلاثي الأخير، من السنة التالية.",
    ref: "CTCA 29، 30، قانون المالية 2027",
    to: "/dashboard/g50",
    words: "déduction état fournisseurs espèces omise خصم مورد نسيان",
  },
  {
    id: "g50",
    topic: "tva",
    title: "متى يُقدَّم تصريح G50",
    text: "كل شهر قبل يوم 20 من الشهر التالي، مع الدفع. النظام المبسّط للمهن غير التجارية، والخاضع للضريبة الجزافية الذي له عمال، يصرّحان كل ثلاثة أشهر: قبل 20 جانفي وأفريل وجويلية وأكتوبر.",
    ref: "CTCA 76، CIDTA 129",
    to: "/dashboard/deadlines",
    words: "échéance déclaration mensuelle trimestrielle أجل تصريح",
  },
  {
    id: "ibs",
    topic: "profit",
    title: "نسب الضريبة على أرباح الشركات IBS",
    text: "19% لإنتاج السلع، و23% للبناء والأشغال العمومية والري والسياحة والحمامات المعدنية ما عدا وكالات الأسفار، و26% لباقي الأنشطة. من يمارس عدة أنشطة يمسك محاسبة تفصل بينها. الحد الأدنى 10 000 دج في السنة، ولو كانت النتيجة خسارة.",
    ref: "CIDTA 150، 356",
    to: "/dashboard/annual-tax",
    words: "impôt bénéfices sociétés taux شركة نسبة",
  },
  {
    id: "advances",
    topic: "profit",
    title: "التسبيقات على الضريبة",
    text: "الشركة تدفع ثلاثة تسبيقات، كل واحد 30% من ضريبة آخر سنة مقفلة: قبل 20 مارس و20 جوان و20 نوفمبر. الشركة الجديدة تحسبها على 5% من رأس مالها. الشخص الطبيعي في النظام الحقيقي يدفع تسبيقين على IRG: قبل 20 مارس و20 جوان. الباقي يُدفع بعد التصريح السنوي.",
    ref: "CIDTA 355، 356",
    to: "/dashboard/g50",
    words: "acomptes provisionnels solde liquidation تسبيق",
  },
  {
    id: "annual",
    topic: "profit",
    title: "التصريح السنوي بالأرباح",
    text: "الشركات تقدّم G4 والأشخاص الطبيعيون G11 أو G13 مع G1، قبل 30 أفريل من السنة التالية. تمدّد الإدارة هذا الأجل في أغلب السنوات، فراقب إعلاناتها.",
    ref: "CIDTA 18، 99، 151",
    to: "/dashboard/annual-tax",
    words: "déclaration annuelle bilan g4 g11 g13 g1 سنوي",
  },
  {
    id: "tls",
    topic: "profit",
    title: "TAP مُلغى، والرسم المحلي للتضامن",
    text: "أُلغي الرسم على النشاط المهني لكل المكلفين منذ 1 جانفي 2024. بقي الرسم المحلي للتضامن للأنشطة المنجمية (1,5%) ولنقل المحروقات بالأنابيب (3%) فقط.",
    ref: "قانون المالية 2024، المادتان 14 و15",
    words: "tap taxe activité professionnelle solidarité ملغى",
  },
  {
    id: "ifu",
    topic: "ifu",
    title: "الضريبة الجزافية الوحيدة IFU",
    text: "للأشخاص الطبيعيين الذين لا يتجاوز رقم أعمالهم 8 000 000 دج في السنة. 5% على الإنتاج والبيع، و12% على باقي الأنشطة، والحد الأدنى 30 000 دج. تعوّض TVA والضريبة على الربح، فلا TVA على الفواتير ولا استرجاع لها.",
    ref: "CIDTA 282 ter، 282 sexies، 365 bis",
    to: "/dashboard/ifu",
    words: "forfaitaire unique جزافي plafond سقف 8 ملايين",
  },
  {
    id: "ifu-returns",
    topic: "ifu",
    title: "تصريحا G12 وG12 bis",
    text: "G12 تصريح تقديري قبل 30 جوان، وتدفع معه نصف الضريبة، ثم ربعها بين 1 و15 سبتمبر وربعها بين 1 و15 ديسمبر. G12 bis تصريح برقم الأعمال المحقق قبل 20 جانفي من السنة التالية، وتدفع معه الفرق. من بدأ نشاطه خلال السنة يقدّم G12 bis فقط. التأخر يزيد الضريبة 10% ثم 20% ثم 25%. منذ 2027: التصريح عن بعد واجب عند المصالح المجهزة، وعدم تقديم G12 غرامته 30 000 دج.",
    ref: "CPF 1، CIDTA 282 quater، 365، 282 nonies، 282 decies، قانون المالية 2027",
    to: "/dashboard/ifu",
    words: "déclaration prévisionnelle définitive majoration تأخر غرامة",
  },
  {
    id: "epay",
    topic: "ifu",
    title: "تخفيض 10% لمن يقبض إلكترونياً",
    text: "من قبض نصف رقم أعماله على الأقل بالدفع الإلكتروني يُخفَّض له 10% من الضريبة. يخص الخاضعين للضريبة الجزافية والمهن غير التجارية، للعمليات حتى 31 ديسمبر 2028. قدّم ما يثبت القبض الإلكتروني مع التصريح السنوي.",
    ref: "قانون المالية 2027",
    to: "/dashboard/ifu",
    words: "paiement électronique réduction tpe بطاقة تخفيض",
  },
  {
    id: "auto",
    topic: "ifu",
    title: "المقاول الذاتي",
    text: "0,5% من رقم الأعمال، والحد الأدنى 10 000 دج، والسقف 5 000 000 دج في السنة. النشاط يجب أن يكون في القائمة الرسمية، ولا يحتاج سجلاً تجارياً.",
    ref: "القانون 22-23، قانون المالية 2024 المادة 18",
    to: "/dashboard/ifu",
    words: "auto-entrepreneur autoentrepreneur مقاول ذاتي بطاقة",
  },
  {
    id: "irg",
    topic: "wages",
    title: "IRG على الأجور",
    text: "الأجر الخاضع هو الخام ناقص اشتراك العامل 9%. السلم الشهري: 0% حتى 20 000 دج، 23% حتى 40 000، 27% حتى 80 000، 30% حتى 160 000، 33% حتى 320 000، و35% فوقها. ثم تخفيض 40% من الضريبة، لا يقل عن 1 000 دج ولا يزيد على 1 500 دج. لا ضريبة على أجر خاضع حتى 30 000 دج. وبين 30 001 و35 000 دج تخفيض ثانٍ: IRG بعد التخفيض الأول × 137/51 − 27 925/8.",
    ref: "CIDTA 104",
    to: "/dashboard/payroll",
    words: "salaire barème أجر سلم abattement راتب",
  },
  {
    id: "cnas",
    topic: "wages",
    title: "اشتراكات CNAS",
    text: "35% من الأجر الخام: 26% على صاحب العمل و9% على العامل. تُدفع خلال 30 يوماً بعد نهاية الشهر لمن له 10 عمال فأكثر، وبعد نهاية الثلاثي لمن له أقل. التصريح السنوي بالأجور والعمال DAS خلال 30 يوماً بعد نهاية السنة.",
    ref: "القانون 83-14، المادتان 14 و21",
    to: "/dashboard/payroll",
    words: "sécurité sociale das cotisations ضمان اجتماعي عمال",
  },
  {
    id: "casnos",
    topic: "wages",
    title: "اشتراك CASNOS لصاحب النشاط",
    text: "15% من الدخل السنوي الخاضع للضريبة، بين حد أدنى وحد أقصى يتبعان الأجر الوطني الأدنى المضمون. يُدفع مرة في السنة قبل 30 جوان.",
    ref: "المرسوم التنفيذي 15-289",
    to: "/dashboard/deadlines",
    words: "non salariés indépendant غير الأجراء تقاعد",
  },
  {
    id: "invoice",
    topic: "invoices",
    title: "ما يجب أن تحمله الفاتورة",
    text: "البائع: الاسم، الشكل القانوني، النشاط، العنوان، الهاتف، رأس المال، RC وNIS. الزبون: الاسم والعنوان وRC وNIS إن كان تاجراً. ثم الرقم والتاريخ، وطريقة الدفع وأجله، والوصف والكمية والسعر دون رسم، وTVA، والمجموع بالأرقام والحروف، وختم البائع وتوقيعه. الأرقام متسلسلة دون انقطاع.",
    ref: "القانون 04-02، المرسوم التنفيذي 05-468",
    to: "/dashboard/invoices",
    words: "facture mentions obligatoires بيانات ترقيم numérotation",
  },
  {
    id: "stamp",
    topic: "invoices",
    title: "طابع المخالصة على الدفع نقداً",
    text: "لا شيء حتى 300 دج. ثم عن كل 100 دج، ولو لم تكتمل: 1 دج إذا كان المبلغ حتى 30 000 دج، و1,5 دج حتى 100 000 دج، و2 دج فوقها. الحد الأدنى 5 دج، والأقصى 10 000 دج منذ 1 جانفي 2027. الدفع بالصك أو التحويل أو البطاقة معفى.",
    ref: "قانون الطابع 100، قانون المالية 2025 المادة 46، قانون المالية 2027",
    to: "/dashboard/invoices",
    words: "timbre quittance espèces نقدا cash",
  },
  {
    id: "books",
    topic: "books",
    title: "الدفاتر المحاسبية",
    text: "المخطط المحاسبي SCF فيه سبعة أصناف: 1 رؤوس الأموال، 2 التثبيتات، 3 المخزونات، 4 الغير، 5 المالية، 6 الأعباء، 7 المنتجات. تمسك المؤسسة دفتراً يومياً ودفتراً كبيراً ودفتر جرد، وتحفظها مع وثائقها 10 سنوات.",
    ref: "القانون 07-11، القرار المؤرخ في 26 جويلية 2008",
    to: "/dashboard/scf",
    words: "scf plan comptable journal grand livre inventaire محاسبة",
  },
  {
    id: "software",
    topic: "books",
    title: "المحاسبة ببرنامج منذ 2027",
    text: "من يمسك محاسبته ببرنامج يسلّم المفتش نسخة رقمية من القيود في أول زيارة، وتعهد الناشر بأن البيانات لا تتغيّر، ومؤمّنة ومحفوظة ومؤرشفة. والتاجر الذي يبيع دون فاتورة ببرنامج صندوق يحتاج التعهد أو شهادة، وإلا غرامة 500 000 دج عن كل برنامج. لم تُنشر بعد نماذج التعهد وملف القيود.",
    ref: "CPF 20 ter، CTCA 51 bis و115 bis، قانونا المالية 2026 و2027",
    to: "/dashboard/scf",
    words: "logiciel éditeur engagement caisse contrôle fiscal inaltérabilité مراقبة تعهد",
  },
  {
    id: "accounts",
    topic: "books",
    title: "المصادقة على الحسابات وإيداعها",
    text: "تصادق الجمعية العامة على حسابات السنة خلال ستة أشهر بعد نهايتها، ثم تودعها الشركة لدى المركز الوطني للسجل التجاري خلال الشهر التالي.",
    ref: "القانون التجاري 584، 676، 717",
    to: "/dashboard/deadlines",
    words: "cnrc comptes sociaux assemblée générale إيداع جمعية",
  },
];

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0652]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه");

/** Rules that hold every word of a search, in the text shown and in its search words. */
export function searchRules(q: string, shown: (r: Rule) => string): Rule[] {
  const needles = plain(q).split(/\s+/).filter(Boolean);
  return RULES.filter((r) => {
    const all = plain(`${shown(r)} ${r.title} ${r.text} ${r.ref} ${r.words}`);
    return needles.every((n) => all.includes(n));
  });
}

/** The same rules, written for the assistant. */
export const rulesForAssistant = () =>
  RULES.map((r) => `- ${r.title}: ${r.text} [${r.ref}]`).join("\n");

/** Library texts that share the most words with a question, three at most. */
export function closestTexts<
  T extends { title: string; content: string; keywords: string[] | null },
>(question: string, texts: T[]): T[] {
  const words = [...new Set(plain(question).split(/[^\p{L}\p{N}]+/u))].filter((w) => w.length > 3);
  return texts
    .map((t) => {
      const all = plain(`${t.title} ${(t.keywords ?? []).join(" ")} ${t.content}`);
      return { t, hits: words.filter((w) => all.includes(w)).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((x) => x.t);
}
