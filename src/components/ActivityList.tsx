import { Loader2 } from "lucide-react";
import { dateLocale, tr } from "@/lib/tr";

/** "<action>:<table>" → the phrase shown, e.g. "update:tax_invoices" → "عدّل فاتورة". */
const PHRASES: Record<string, string> = {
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
  "request:g50_declarations": "أرسل للموافقة تصريحاً",
  "request:tax_invoices": "أرسل للموافقة فاتورة",
  "request:payroll_slips": "أرسل للموافقة كشف أجر",
  "request:scf_journal_entries": "أرسل للموافقة قيداً محاسبياً",
  "approve:g50_declarations": "وافق على تصريحاً",
  "approve:tax_invoices": "وافق على فاتورة",
  "approve:payroll_slips": "وافق على كشف أجر",
  "approve:scf_journal_entries": "وافق على قيداً محاسبياً",
  "reject:g50_declarations": "أعاد للتعديل تصريحاً",
  "reject:tax_invoices": "أعاد للتعديل فاتورة",
  "reject:payroll_slips": "أعاد للتعديل كشف أجر",
  "reject:scf_journal_entries": "أعاد للتعديل قيداً محاسبياً",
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
            {a.summary ? <span className="text-muted-foreground"> · {a.summary}</span> : null}
          </span>
          <time className="text-xs text-muted-foreground tabular-nums">{when(a.created_at)}</time>
        </li>
      ))}
    </ol>
  );
}
