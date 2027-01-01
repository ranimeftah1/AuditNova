import { Loader2 } from "lucide-react";
import { dateLocale, tr } from "@/lib/tr";

/** "<action>:<table>" → the phrase shown, e.g. "update:tax_invoices" → "عدّل فاتورة". */
export const PHRASES: Record<string, string> = {
  "insert:company_assets": "أضاف تثبيتاً",
  "update:company_assets": "عدّل تثبيتاً",
  "delete:company_assets": "حذف تثبيتاً",
  "update:companies": "عدّل بطاقة المؤسسة",
  "insert:g50_declarations": "أضاف تصريحاً",
  "insert:tax_invoices": "أضاف فاتورة",
  "insert:payroll_slips": "أضاف كشف أجر",
  "insert:scf_journal_entries": "أضاف قيداً محاسبياً",
  "update:g50_declarations": "عدّل تصريحاً",
  "update:tax_invoices": "عدّل فاتورة",
  "update:payroll_slips": "عدّل كشف أجر",
  "update:scf_journal_entries": "عدّل قيداً محاسبياً",
  "delete:g50_declarations": "حذف تصريحاً",
  "delete:tax_invoices": "حذف فاتورة",
  "delete:payroll_slips": "حذف كشف أجر",
  "delete:scf_journal_entries": "حذف قيداً محاسبياً",
  "insert:invoice_payments": "أضاف دفعة",
  "delete:invoice_payments": "حذف دفعة",
  "insert:month_closings": "أقفل شهراً",
  "delete:month_closings": "أعاد فتح شهر",
  "request:g50_declarations": "أرسل تصريحاً للموافقة",
  "request:tax_invoices": "أرسل فاتورة للموافقة",
  "request:payroll_slips": "أرسل كشف أجر للموافقة",
  "request:scf_journal_entries": "أرسل قيداً محاسبياً للموافقة",
  "approve:g50_declarations": "وافق على تصريح",
  "approve:tax_invoices": "وافق على فاتورة",
  "approve:payroll_slips": "وافق على كشف أجر",
  "approve:scf_journal_entries": "وافق على قيد محاسبي",
  "reject:g50_declarations": "أعاد تصريحاً للتعديل",
  "reject:tax_invoices": "أعاد فاتورة للتعديل",
  "reject:payroll_slips": "أعاد كشف أجر للتعديل",
  "reject:scf_journal_entries": "أعاد قيداً محاسبياً للتعديل",
};

type Item = {
  id: string;
  created_at: string;
  actor: string;
  isMe: boolean;
  action: string;
  entity: string;
  summary: string;
};

/** Who changed what in a company's file, newest first. */
export function ActivityList({ items, loading }: { items?: Item[]; loading?: boolean }) {
  if (loading) {
    return (
      <div className="flex justify-center py-6 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }
  if (!items?.length) {
    return (
      <p className="py-4 text-sm text-muted-foreground">
        {tr(
          "لا توجد تغييرات مسجلة بعد. تظهر هنا كل إضافة أو تعديل على التصاريح والفواتير والأجور والقيود.",
        )}
      </p>
    );
  }
  const when = (d: string) =>
    new Date(d).toLocaleString(dateLocale(), {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <ol className="divide-y">
      {items.map((a) => (
        <li
          key={a.id}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
        >
          <span>
            <span className="font-medium">{a.isMe ? tr("أنت") : a.actor}</span>{" "}
            {tr(PHRASES[`${a.action}:${a.entity}`] ?? `${a.action} ${a.entity}`)}
            {a.summary && (
              <span className="text-muted-foreground">
                : <bdi>{a.summary}</bdi>
              </span>
            )}
          </span>
          <time className="text-xs text-muted-foreground tabular-nums">{when(a.created_at)}</time>
        </li>
      ))}
    </ol>
  );
}
