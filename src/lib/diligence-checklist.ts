import type { DocumentCategory } from "@/lib/documents.functions";
import { trDeep } from "@/lib/tr";

/**
 * Due-diligence checklist for an Algerian startup or SME. Each item names the
 * document an investor asks for and the documents-vault category the startup
 * will usually file it under.
 */
export type DdItemDef = {
  key: string;
  label: string;
  hint: string;
  docCategory: DocumentCategory;
};

export type DdSection = { key: string; title: string; items: DdItemDef[] };

export const DD_SECTIONS: DdSection[] = trDeep([
  {
    key: "legal",
    title: "الوضعية القانونية",
    items: [
      {
        key: "rc",
        label: "مستخرج السجل التجاري",
        hint: "ساري المفعول، يطابق النشاط المصرّح به",
        docCategory: "legal",
      },
      {
        key: "statuts",
        label: "القانون الأساسي للشركة",
        hint: "آخر نسخة مع التعديلات",
        docCategory: "legal",
      },
      {
        key: "nif_nis",
        label: "بطاقتا NIF و NIS",
        hint: "رقم التعريف الجبائي والإحصائي",
        docCategory: "legal",
      },
      {
        key: "shareholders",
        label: "جدول المساهمين",
        hint: "توزيع الحصص وأي اتفاقات بين الشركاء",
        docCategory: "legal",
      },
      {
        key: "label",
        label: "قرار لابل Startup أو مشروع مبتكر",
        hint: "إن وُجد، مع تاريخ الصلاحية",
        docCategory: "legal",
      },
    ],
  },
  {
    key: "financial",
    title: "الوضعية المالية",
    items: [
      {
        key: "bilans",
        label: "الميزانيات وجداول حسابات النتائج",
        hint: "آخر سنتين وفق النظام المحاسبي المالي SCF",
        docCategory: "financial",
      },
      { key: "bank", label: "كشوف الحسابات البنكية", hint: "آخر 6 أشهر", docCategory: "financial" },
      {
        key: "business_plan",
        label: "مخطط الأعمال والتوقعات المالية",
        hint: "3 إلى 5 سنوات مع الفرضيات",
        docCategory: "financial",
      },
      {
        key: "debts",
        label: "قائمة الديون والقروض",
        hint: "المبالغ، الآجال، الضمانات",
        docCategory: "financial",
      },
    ],
  },
  {
    key: "tax_social",
    title: "الالتزامات الجبائية والاجتماعية",
    items: [
      { key: "g50", label: "إثبات إيداع تصاريح G50", hint: "آخر 12 شهراً", docCategory: "tax" },
      {
        key: "tax_status",
        label: "شهادة الوضعية الجبائية (مستخرج الجدول)",
        hint: "صادرة منذ أقل من 3 أشهر",
        docCategory: "tax",
      },
      {
        key: "cnas",
        label: "شهادة أداء اشتراكات CNAS",
        hint: "للعمال الأجراء",
        docCategory: "social",
      },
      {
        key: "casnos",
        label: "شهادة CASNOS",
        hint: "للمسيّرين وغير الأجراء",
        docCategory: "social",
      },
    ],
  },
  {
    key: "ip_ops",
    title: "الملكية الفكرية والنشاط",
    items: [
      {
        key: "inapi",
        label: "تسجيل العلامة أو البراءة لدى INAPI",
        hint: "شهادة الإيداع أو التسجيل",
        docCategory: "ip",
      },
      {
        key: "contracts",
        label: "العقود الرئيسية",
        hint: "أهم الزبائن والموردين والشركاء",
        docCategory: "contract",
      },
      {
        key: "team",
        label: "السير الذاتية للفريق المؤسس",
        hint: "الخبرات والأدوار ونسب التفرغ",
        docCategory: "other",
      },
      {
        key: "litigation",
        label: "التصريح بالنزاعات القائمة",
        hint: "قضائية، جبائية أو عمالية",
        docCategory: "legal",
      },
    ],
  },
]);

export const DD_ITEMS: DdItemDef[] = DD_SECTIONS.flatMap((s) => s.items);
export const DD_ITEM_BY_KEY = new Map(DD_ITEMS.map((i) => [i.key, i]));

export const DD_STATUSES = ["todo", "requested", "received", "verified", "issue", "na"] as const;
export type DdStatus = (typeof DD_STATUSES)[number];

export const DD_STATUS_LABELS: Record<DdStatus, string> = trDeep({
  todo: "لم يُطلب",
  requested: "مطلوب من المؤسسة",
  received: "تم الاستلام",
  verified: "تم التحقق",
  issue: "فيه ملاحظة",
  na: "لا ينطبق",
});
