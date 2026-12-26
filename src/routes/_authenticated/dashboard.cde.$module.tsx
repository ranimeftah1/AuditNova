import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BmcCanvas } from "@/components/memo/BmcCanvas";
import { ChapterShell } from "@/components/memo/ChapterShell";
import { CostsEditor } from "@/components/memo/CostsEditor";
import { ExtraParagraphs } from "@/components/memo/ExtraParagraphs";
import { MarketEditor } from "@/components/memo/MarketEditor";
import { useProjectMemo } from "@/components/memo/memo-context";
import { SwotMatrix } from "@/components/memo/SwotMatrix";
import { TechnicalEditor } from "@/components/memo/TechnicalEditor";
import { FinancialPlanBuilder } from "@/components/FinancialPlanBuilder";
import { ensureCdeAccount } from "@/lib/enterprise-access";
import { emptyFinancialPlan, formatDzd } from "@/lib/financial-plan";
import { costTotals, MEMO_CHAPTERS, type MemoChapter } from "@/lib/memo/content";
import { tr } from "@/lib/tr";

export const Route = createFileRoute("/_authenticated/dashboard/cde/$module")({
  beforeLoad: ensureCdeAccount,
  component: CdeChapterPage,
});

function CdeChapterPage() {
  const { module } = Route.useParams();
  const chapter = MEMO_CHAPTERS.find((c) => c === module);
  if (!chapter) {
    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <p>{tr("هذا الفصل غير موجود في المذكرة.")}</p>
        <Link to="/dashboard/cde" className="font-semibold text-primary underline">
          {tr("عد إلى المذكرة")}
        </Link>
      </div>
    );
  }
  return (
    <ChapterShell key={chapter} chapter={chapter}>
      <Chapter chapter={chapter} />
    </ChapterShell>
  );
}

function Chapter({ chapter }: { chapter: MemoChapter }) {
  const { memo, setPart, setPlan } = useProjectMemo();
  const { parts } = memo;
  // The rows of a new plan get their ids once, not at every keystroke.
  const [blankPlan] = useState(emptyFinancialPlan);

  if (chapter === "financial") {
    return <FinancialPlanBuilder plan={memo.plan ?? blankPlan} onChange={setPlan} />;
  }
  const costs = costTotals(parts.costs);
  const perMonth = (n: number) =>
    n ? tr("من التكاليف: {{v0}} في الشهر", { v0: formatDzd(n) }) : undefined;

  return (
    <>
      {chapter === "market" && (
        <MarketEditor content={parts.market} onChange={(c) => setPart("market", c)} />
      )}
      {chapter === "swot" && (
        <SwotMatrix content={parts.swot} onChange={(c) => setPart("swot", c)} />
      )}
      {chapter === "bmc" && (
        <BmcCanvas
          content={parts.bmc}
          onChange={(c) => setPart("bmc", c)}
          facts={{ costStructure: perMonth(costs.costs), revenueStreams: perMonth(costs.revenue) }}
        />
      )}
      {chapter === "technical" && (
        <TechnicalEditor content={parts.technical} onChange={(c) => setPart("technical", c)} />
      )}
      {chapter === "costs" && (
        <CostsEditor
          content={parts.costs}
          equipment={parts.technical.equipment}
          onChange={(c) => setPart("costs", c)}
        />
      )}
      <ExtraParagraphs
        extra={parts[chapter].extra}
        onChange={(extra) => setPart(chapter, { ...parts[chapter], extra } as never)}
      />
    </>
  );
}
