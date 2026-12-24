import { useTranslation } from "react-i18next";
import { IdeaList } from "@/components/memo/IdeaList";
import { ZONES } from "@/components/memo/zones";
import { BMC_BLOCKS, type BmcBlockId } from "@/lib/bmc";
import type { MemoContent } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Canvas = MemoContent["bmc"];

/**
 * The canvas, written straight into its nine boxes. On a wide screen it has the
 * usual layout; on a phone the boxes follow one another in the order to fill them.
 */
export function BmcCanvas({
  content,
  onChange,
  facts = {},
}: {
  content: Canvas;
  onChange: (content: Canvas) => void;
  /** A figure from another chapter, shown under the box it belongs to. */
  facts?: Partial<Record<BmcBlockId, string>>;
}) {
  const { t } = useTranslation();
  const next = BMC_BLOCKS.find((b) => content[b.id].length === 0)?.id;

  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {Object.values(ZONES).map((z) => (
          <li key={z.name} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-sm", z.mark)} aria-hidden /> {tr(z.name)}
          </li>
        ))}
      </ul>
      <ol className="grid gap-3 lg:grid-cols-10 lg:gap-px lg:overflow-hidden lg:rounded-2xl lg:border lg:bg-border">
        {BMC_BLOCKS.map((block, i) => {
          const zone = ZONES[block.zone];
          const title = t(`bmc.blocks.${block.id}`);
          return (
            <li
              key={block.id}
              className={cn(
                "relative flex min-h-36 flex-col rounded-xl border bg-card p-3 pt-4 lg:rounded-none lg:border-0",
                block.place,
              )}
            >
              <span
                className={cn(
                  "absolute inset-x-0 top-0 h-1 rounded-t-xl lg:rounded-none",
                  zone.mark,
                )}
                aria-hidden
              />
              <h3 className="mb-2 flex items-baseline gap-1.5 px-1 text-sm font-bold">
                <span className="text-muted-foreground tabular-nums">{i + 1}</span>
                {title}
              </h3>
              <IdeaList
                label={title}
                ideas={content[block.id]}
                onChange={(ideas) => onChange({ ...content, [block.id]: ideas })}
                tint={zone.tint}
                hint={tr(block.question)}
                wide={block.zone === "money"}
              />
              {facts[block.id] && (
                <p className="mt-2 px-1 text-xs text-muted-foreground">{facts[block.id]}</p>
              )}
              {next === block.id && i > 0 && (
                <span className="sr-only">{tr("الخانة التالية التي تنتظرك")}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
