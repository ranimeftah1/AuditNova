import { SWOT_BOXES, ZONES } from "@/components/memo/zones";
import type { Memo } from "@/lib/cde.functions";
import { BMC_BLOCKS } from "@/lib/bmc";
import { computeFinancialPlan, formatDzd } from "@/lib/financial-plan";
import { costTotals, filledKeys, type MemoChapter } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const EMPTY = "bg-muted-foreground/20";

/** Same layout as the canvas itself, in miniature. */
const MINI_PLACE: Record<string, string> = {
  keyPartners: "col-span-2 col-start-1 row-span-2 row-start-1",
  keyActivities: "col-span-2 col-start-3 row-start-1",
  keyResources: "col-span-2 col-start-3 row-start-2",
  valuePropositions: "col-span-2 col-start-5 row-span-2 row-start-1",
  customerRelationships: "col-span-2 col-start-7 row-start-1",
  channels: "col-span-2 col-start-7 row-start-2",
  customerSegments: "col-span-2 col-start-9 row-span-2 row-start-1",
  costStructure: "col-span-5 col-start-1 row-start-3",
  revenueStreams: "col-span-5 col-start-6 row-start-3",
};

function Drawing({ chapter, memo }: { chapter: MemoChapter; memo: Memo }) {
  const { parts, plan } = memo;
  switch (chapter) {
    case "bmc":
      return (
        <div className="grid h-full w-full grid-cols-10 grid-rows-[1fr_1fr_0.7fr] gap-1">
          {BMC_BLOCKS.map((b) => (
            <span
              key={b.id}
              className={cn(
                "rounded-sm",
                MINI_PLACE[b.id],
                parts.bmc[b.id].length ? ZONES[b.zone].mark : EMPTY,
              )}
            />
          ))}
        </div>
      );
    case "swot":
      return (
        <div className="grid h-full w-full grid-cols-2 gap-1">
          {SWOT_BOXES.map((b) => {
            const n = parts.swot[b.id].length;
            return (
              <span
                key={b.id}
                className="flex flex-col justify-center gap-1 rounded-sm bg-muted px-2"
              >
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={cn("h-1.5 rounded-full", i < n ? b.mark : EMPTY)}
                    style={{ width: `${[85, 60, 72][i]}%` }}
                  />
                ))}
              </span>
            );
          })}
        </div>
      );
    case "market":
      return (
        <div className="flex h-full w-full flex-col justify-between py-1">
          {filledKeys("market", parts.market).map((k, i) => (
            <span
              key={k.key}
              className={cn("h-2.5 rounded-full", k.filled ? "bg-primary" : EMPTY)}
              style={{ width: `${[92, 70, 84, 58, 76][i]}%` }}
            />
          ))}
        </div>
      );
    case "technical": {
      const rows = parts.technical.schedule.filter((r) => r.task.trim()).slice(0, 5);
      const sample = [
        { start: 1, months: 2 },
        { start: 2, months: 3 },
        { start: 4, months: 2 },
        { start: 5, months: 2 },
      ];
      const bars = rows.length ? rows : sample;
      const end = Math.max(6, ...bars.map((r) => r.start + r.months - 1));
      return (
        <div className="flex h-full w-full flex-col justify-around">
          {bars.map((r, i) => (
            <span
              key={i}
              className="grid"
              style={{ gridTemplateColumns: `repeat(${end}, minmax(0, 1fr))` }}
            >
              <span
                className={cn("h-3 rounded-sm", rows.length ? "bg-primary" : EMPTY)}
                style={{ gridColumn: `${r.start} / span ${r.months}` }}
              />
            </span>
          ))}
        </div>
      );
    }
    case "costs": {
      const t = costTotals(parts.costs);
      const most = Math.max(t.revenue, t.costs);
      return (
        <div className="flex h-full w-full flex-col justify-center gap-2.5">
          <span
            className={cn("h-5 rounded-sm", t.revenue ? "bg-primary" : EMPTY)}
            style={{ width: `${most ? Math.max(4, (t.revenue / most) * 100) : 80}%` }}
          />
          <span
            className={cn("h-5 rounded-sm", t.costs ? "bg-amber-500" : EMPTY)}
            style={{ width: `${most ? Math.max(4, (t.costs / most) * 100) : 55}%` }}
          />
        </div>
      );
    }
    case "financial": {
      const years = plan ? computeFinancialPlan(plan).years.map((y) => y.revenue) : [];
      const most = Math.max(0, ...years);
      const heights = most ? years.map((v) => Math.max(4, (v / most) * 100)) : [28, 42, 56, 74, 92];
      return (
        <div className="flex h-full w-full items-end gap-2">
          {heights.map((h, i) => (
            <span
              key={i}
              className={cn("flex-1 rounded-t-sm", most ? "bg-primary" : EMPTY)}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      );
    }
  }
}

/** The one figure worth seeing from outside a chapter, when there is one. */
export function chapterFigure(chapter: MemoChapter, memo: Memo): string | null {
  if (chapter === "costs") {
    const t = costTotals(memo.parts.costs);
    return t.investment ? tr("استثمار {{v0}}", { v0: formatDzd(t.investment) }) : null;
  }
  if (chapter === "financial" && memo.plan) {
    const [first] = computeFinancialPlan(memo.plan).years;
    return first.revenue
      ? tr("رقم أعمال السنة الأولى {{v0}}", { v0: formatDzd(first.revenue) })
      : null;
  }
  return null;
}

/** A drawing of what the chapter holds so far: coloured where written, grey where empty. */
export function ChapterPreview(props: { chapter: MemoChapter; memo: Memo }) {
  return (
    <div aria-hidden className="h-24 w-full rounded-xl bg-muted/50 p-3">
      <Drawing {...props} />
    </div>
  );
}
