export const ACCOUNT_TYPES = ["enterprise", "professional", "academic", "investor"] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Ids saved in `profiles.account_subtype`; their names are in the locale files. */
export const SUBTYPES: Record<AccountType, string[]> = {
  enterprise: ["Startup", "SME", "Micro Enterprise"],
  professional: ["Accountant", "Auditor", "Financial Consultant", "Business Mentor"],
  academic: ["Student", "Professor", "Researcher"],
  investor: ["Investor"],
};

/** What each choice opens, in one line: the kind of account cannot be changed alone later. */
export const SUBTYPE_HINTS: Record<string, string> = {
  Startup: "فكرة جديدة تكبر بسرعة: جاهزية، مستثمرون وملف القرار 1275.",
  SME: "مؤسسة تعمل اليوم: فواتير، أجور، G50 ومؤشرات.",
  "Micro Enterprise": "مشروع جديد أو نشاط صغير: مذكرة CDE ثم الفواتير والتصريحات.",
  Accountant: "تعمل على ملفات زبائنك وتصاريحهم من حسابك.",
  Auditor: "مهام التدقيق والتحليل والامتثال لزبائنك.",
  "Financial Consultant": "تحليل ملفات زبائنك ومتابعة مواعيدهم.",
  "Business Mentor": "ترافق أصحاب المشاريع وتقرأ مذكراتهم.",
  Student: "مسار التخرج، التمارين والمؤسسة التدريبية.",
  Professor: "نشر الدروس والإشراف على مذكرات طلبتك.",
  Researcher: "خطة البحث والمراجع والتمارين.",
  Investor: "اكتشاف الفرص، العناية الواجبة والمحفظة.",
};

export const isAccountChoice = (type: string, subtype: string) =>
  (SUBTYPES[type as AccountType] ?? []).includes(subtype);
