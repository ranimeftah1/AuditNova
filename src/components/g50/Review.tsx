import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, FileSpreadsheet, Plus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOwnerArg } from "@/lib/acting-client";
import { dz } from "@/lib/dz";
import { getG50Review } from "@/lib/g50-review.functions";
import { fmtDate } from "@/lib/format-time";
import type { TvaLineInput } from "@/lib/tax/calculations";
import { exportSuppliers } from "@/lib/tax/export-suppliers";
import { omittedLines, reviewG50, type Finding, type ReviewReturn } from "@/lib/tax/g50-review";
import { daysBetween } from "@/lib/tax/invoicing";
import { useCompany } from "@/lib/use-company";
import { useTypedServerFn } from "@/lib/use-typed-server-fn";
import { tr } from "@/lib/tr";

const SHOWN = 6;

/** Where the member goes to correct a finding. */
const FIX_AT: Record<string, { to: string; text: string }> = {
  card: { to: "/dashboard/company", text: "أكمل البطاقة" },
  supplier: { to: "/dashboard/invoices", text: "افتح الفواتير" },
  cash: { to: "/dashboard/invoices", text: "افتح الفواتير" },
  twice: { to: "/dashboard/invoices", text: "افتح الفواتير" },
  payslips: { to: "/dashboard/payroll", text: "افتح الأجور" },
};

/** The second look at the return, before it is filed. */
export function Review({
  year,
  month,
  current,
  addLines,
}: {
  year: number;
  month: number;
  current: ReviewReturn;
  addLines: (lines: TvaLineInput[]) => void;
}) {
  const ownerArg = useOwnerArg();
  const company = useCompany();
  const readFn = useTypedServerFn(getG50Review);
  const { data: facts } = useQuery({
    queryKey: ["g50-month", "review", ownerArg.ownerId ?? "me", year, month],
    queryFn: () => readFn({ year, month, ...ownerArg }),
  });
  const { collected, creditCarried, creditExpected } = current;
  const { number, yearTax } = current.advance;
  const found = useMemo(
    () =>
      facts
        ? reviewG50(facts, {
            collected,
            creditCarried,
            creditExpected,
            advance: { number, yearTax },
          })
        : null,
    [facts, collected, creditCarried, creditExpected, number, yearTax],
  );
  if (!facts || !found) return null;
  const bought = facts.invoices.filter((i) => i.type === "purchase");
  const left = daysBetween(facts.today, facts.due);
  const fixes = found.filter((x) => x.level === "fix").length;
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5" aria-labelledby="review-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="review-title" className="text-lg font-bold">
            {tr("مراجعة قبل الإيداع")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {left >= 0
              ? tr("آخر أجل {{v0}}. الأيام الباقية: {{v1}}.", { v0: fmtDate(facts.due), v1: left })
              : tr("آخر أجل كان {{v0}}.", { v0: fmtDate(facts.due) })}{" "}
            {tr("هذه المراجعة قواعد مكتوبة تُطبق على فواتيرك، بلا ذكاء اصطناعي.")}
          </p>
        </div>
        {facts.vat && bought.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportSuppliers(bought, company, `${year}-${String(month).padStart(2, "0")}`).catch(
                () => toast.error(tr("لم يُحفظ الملف. أعد المحاولة.")),
              )
            }
          >
            <FileSpreadsheet aria-hidden /> {tr("جدول المورّدين (Excel)")}
          </Button>
        )}
      </div>
      {found.length === 0 ? (
        <p className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden />
          {tr("لم نجد خطأ ولا نقصاً في هذه الفترة.")}
        </p>
      ) : (
        <>
          <p className="font-medium">
            {fixes > 0
              ? tr("نقاط للتصحيح قبل الإيداع: {{v0}}.", { v0: fixes })
              : tr("لا خطأ ظاهر. انظر في هذه النقاط.")}
          </p>
          <ul className="divide-y">
            {found.map((x) => (
              <Item key={x.id} found={x}>
                {x.id === "omitted" && omittedLines(facts).length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      addLines(
                        omittedLines(facts).map((l) => ({
                          ...l,
                          label: tr("TVA أُغفلت في أشهر سابقة"),
                          type: "deductible",
                          source: "manual",
                        })),
                      );
                      toast.success(tr("أُضيف السطر. احفظ التصريح ليدخل في الحساب."));
                    }}
                  >
                    <Plus aria-hidden /> {tr("أضفها إلى هذا التصريح")}
                  </Button>
                )}
              </Item>
            ))}
          </ul>
        </>
      )}
      {facts.vat && bought.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {tr(
            "جدول المورّدين هو القائمة التي تطلبها المادة 29 مع G50: لكل فاتورة NIF المورّد واسمه وعنوانه وسجله وتاريخها ومبلغها وTVA المخصومة.",
          )}
        </p>
      )}
    </section>
  );
}

function Item({ found: x, children }: { found: Finding; children?: React.ReactNode }) {
  const go = FIX_AT[x.id];
  const Icon = x.level === "fix" ? CircleAlert : TriangleAlert;
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <Icon
        aria-hidden
        className={`mt-0.5 h-5 w-5 shrink-0 ${x.level === "fix" ? "text-destructive" : "text-warning"}`}
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p>
          <span className="sr-only">{x.level === "fix" ? tr("للتصحيح:") : tr("للتأكد:")} </span>
          {tr(
            x.text,
            x.vars &&
              Object.fromEntries(
                Object.entries(x.vars).map(([k, v]) => [k, typeof v === "number" ? dz(v) : v]),
              ),
          )}{" "}
          {go && (
            <Link to={go.to as "/"} className="font-medium text-primary underline">
              {tr(go.text)}
            </Link>
          )}
        </p>
        {x.papers && (
          <ul className="flex flex-wrap gap-1.5 text-sm">
            {x.papers.slice(0, SHOWN).map((p, i) => (
              <li key={i} className="rounded-md bg-muted px-2 py-0.5">
                <bdi>{p}</bdi>
              </li>
            ))}
            {x.papers.length > SHOWN && (
              <li className="px-1 py-0.5 text-muted-foreground">
                {tr("و{{v0}} أخرى", { v0: x.papers.length - SHOWN })}
              </li>
            )}
          </ul>
        )}
        {children}
      </div>
    </li>
  );
}
