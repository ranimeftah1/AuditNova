import { Link } from "@tanstack/react-router";
import type { Books } from "@/lib/books.functions";
import { dz, num } from "@/lib/dz";
import { balanceSheet, incomeStatement, type StatementLine } from "@/lib/tax/statements";
import { currentLang, tr } from "@/lib/tr";
import { cn } from "@/lib/utils";

const nameOf = (l: StatementLine) => (currentLang() === "fr" ? l.fr : tr(l.label));

export function StatementsTab({ books }: { books: Books }) {
  const result = incomeStatement(books.period);
  // What the company has is counted from the start of its books, not of the period.
  const all = [...books.opening, ...books.period];
  const sheet = balanceSheet(all);
  if (!books.period.length && !books.opening.length) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        {tr("لا توجد حركة في هذه المدة.")}
      </p>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-lg font-bold">{tr("حساب النتائج حسب الطبيعة")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("من {{v0}} إلى {{v1}}، بالدينار", { v0: books.from, v1: books.to })}
        </p>
        <Lines lines={result.lines} />
        {result.pendingPurchases !== 0 && (
          <p className="mt-4 rounded-lg bg-warning/10 p-3 text-sm">
            {tr(
              "مشتريات بقيمة {{v0}} دج لم تدخل في تكلفة المبيعات بعد. اكتب قيمة المخزون في «إقفال الشهر» حتى تظهر النتيجة الصحيحة.",
              { v0: dz(result.pendingPurchases) },
            )}
          </p>
        )}
      </section>
      <section className="rounded-xl border bg-card p-5">
        <h2 className="text-lg font-bold">{tr("الميزانية المختصرة")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("في {{v0}}، بالدينار", { v0: books.to })}
        </p>
        <h3 className="mt-4 font-semibold">{tr("الأصول")}</h3>
        <Lines lines={sheet.assets} total={sheet.totalAssets} />
        <h3 className="mt-5 font-semibold">{tr("الخصوم")}</h3>
        <Lines lines={sheet.sources} total={sheet.totalSources} />
      </section>
      <p className="text-sm text-muted-foreground lg:col-span-2">
        {tr(
          "قراءة سريعة من ميزان المراجعة، لمتابعة المؤسسة خلال السنة. القوائم الرسمية يعدّها المحاسب بعد أعمال نهاية السنة: الاهتلاكات والمؤونات والتسويات.",
        )}{" "}
        <Link to="/dashboard/legal-library" className="font-medium text-primary underline">
          {tr("افتح المكتبة القانونية")}
        </Link>
      </p>
    </div>
  );
}

function Lines({ lines, total }: { lines: StatementLine[]; total?: number }) {
  return (
    <dl className="mt-3 text-sm">
      {lines.map((l) => (
        <div
          key={l.key}
          className={cn(
            "flex justify-between gap-4 border-t py-2",
            l.total && "bg-muted/50 px-2 font-semibold",
          )}
        >
          <dt>{nameOf(l)}</dt>
          <dd className="whitespace-nowrap tabular-nums">
            <bdi dir="ltr">{num(l.amount)}</bdi>
          </dd>
        </div>
      ))}
      {total !== undefined && (
        <div className="flex justify-between gap-4 border-t bg-muted/50 px-2 py-2 font-semibold">
          <dt>{tr("المجموع")}</dt>
          <dd className="whitespace-nowrap tabular-nums">
            <bdi dir="ltr">{num(total)}</bdi>
          </dd>
        </div>
      )}
    </dl>
  );
}
