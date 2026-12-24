import { PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowTable } from "@/components/memo/RowTable";
import { formatDzd } from "@/lib/financial-plan";
import { costTotals, type MemoContent } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Costs = MemoContent["costs"];

function verdict(t: ReturnType<typeof costTotals>) {
  if (!t.revenue || !t.costs) {
    return tr("أدخل المصاريف والمبيعات لترى هل يغطي المشروع نفسه.");
  }
  if (t.result <= 0) {
    return tr("المشروع يخسر {{v0}} كل شهر بهذه الأرقام. راجع السعر أو الكمية أو المصاريف.", {
      v0: formatDzd(-t.result),
    });
  }
  return t.payback
    ? tr("يبقى للمشروع {{v0}} كل شهر. مدة استرجاع الاستثمار: حوالي {{v1}} شهر.", {
        v0: formatDzd(t.result),
        v1: t.payback,
      })
    : tr("يبقى للمشروع {{v0}} كل شهر.", { v0: formatDzd(t.result) });
}

function Line({
  name,
  value,
  of,
  mark,
}: {
  name: string;
  value: number;
  of: number;
  mark: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-3 text-sm">
        <span>{name}</span>
        <strong className="tabular-nums">{formatDzd(value)}</strong>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-[width]", mark)}
          style={{ width: `${of ? Math.max(value ? 2 : 0, (value / of) * 100) : 0}%` }}
        />
      </div>
    </div>
  );
}

export function CostsEditor({
  content,
  equipment,
  onChange,
}: {
  content: Costs;
  /** From the technical chapter, offered as investments. */
  equipment: MemoContent["technical"]["equipment"];
  onChange: (content: Costs) => void;
}) {
  const t = costTotals(content);
  const most = Math.max(t.revenue, t.costs);
  const known = new Set(content.investments.map((r) => r.label.trim()));
  const missing = equipment.filter(
    (e) => e.name.trim() && e.qty * e.price > 0 && !known.has(e.name.trim()),
  );
  const amounts = [
    { kind: "text" as const, key: "label" as const, label: tr("البند") },
    { kind: "number" as const, key: "amount" as const, label: tr("المبلغ (دج)") },
  ];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_19rem]">
      <div className="space-y-4">
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-bold">{tr("الاستثمار")}</h2>
              <p className="text-sm text-muted-foreground">{tr("تدفعه مرة واحدة قبل الانطلاق.")}</p>
            </div>
            {missing.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  onChange({
                    ...content,
                    investments: [
                      ...content.investments.filter((r) => r.label.trim() || r.amount),
                      ...missing.map((e) => ({ label: e.name, amount: e.qty * e.price })),
                    ].slice(0, 80),
                  })
                }
              >
                <PackagePlus className="me-1 h-4 w-4" />
                {tr("أضف المعدات من الدراسة التقنية ({{v0}})", { v0: missing.length })}
              </Button>
            )}
          </div>
          <RowTable
            title={tr("الاستثمار")}
            rows={content.investments}
            columns={amounts}
            blank={() => ({ label: "", amount: 0 })}
            onChange={(investments) => onChange({ ...content, investments })}
            addLabel={tr("أضف بنداً")}
          />
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          <div>
            <h2 className="font-bold">{tr("المصاريف كل شهر")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("الكراء، الأجور، المواد الأولية، الكهرباء، الاشتراكات الاجتماعية…")}
            </p>
          </div>
          <RowTable
            title={tr("المصاريف كل شهر")}
            rows={content.monthly}
            columns={amounts}
            blank={() => ({ label: "", amount: 0 })}
            onChange={(monthly) => onChange({ ...content, monthly })}
            addLabel={tr("أضف مصروفاً")}
          />
        </section>
        <section className="space-y-3 rounded-2xl border bg-card p-4">
          <div>
            <h2 className="font-bold">{tr("المبيعات كل شهر")}</h2>
            <p className="text-sm text-muted-foreground">
              {tr("كن حذراً: احسب شهراً عادياً، لا أحسن شهر.")}
            </p>
          </div>
          <RowTable
            title={tr("المبيعات كل شهر")}
            rows={content.revenue}
            columns={[
              { kind: "text", key: "label", label: tr("المنتج أو الخدمة") },
              { kind: "number", key: "qty", label: tr("الكمية في الشهر") },
              { kind: "number", key: "price", label: tr("سعر الوحدة (دج)") },
              { kind: "result", label: tr("المجموع"), of: (r) => formatDzd(r.qty * r.price) },
            ]}
            blank={() => ({ label: "", qty: 0, price: 0 })}
            onChange={(revenue) => onChange({ ...content, revenue })}
            addLabel={tr("أضف منتجاً")}
          />
        </section>
      </div>
      <aside
        aria-label={tr("الحصيلة")}
        className="order-first space-y-4 rounded-2xl border bg-card p-4 lg:sticky lg:top-20 lg:order-none"
      >
        <div>
          <p className="text-sm text-muted-foreground">{tr("الاستثمار المطلوب")}</p>
          <p className="text-2xl font-bold" data-testid="costs-investment">
            {formatDzd(t.investment)}
          </p>
        </div>
        <div className="space-y-3">
          <Line name={tr("مبيعات الشهر")} value={t.revenue} of={most} mark="bg-primary" />
          <Line name={tr("مصاريف الشهر")} value={t.costs} of={most} mark="bg-amber-500" />
        </div>
        <p className="border-t pt-3 text-sm leading-relaxed" data-testid="costs-verdict">
          {verdict(t)}
        </p>
      </aside>
    </div>
  );
}
