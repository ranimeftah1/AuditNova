import { IdeaList } from "@/components/memo/IdeaList";
import { SWOT_BOXES } from "@/components/memo/zones";
import type { MemoContent } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type Swot = MemoContent["swot"];

const AXES = [
  { name: "من داخل المشروع", note: "تتحكم فيها أنت" },
  { name: "من خارج المشروع", note: "لا تتحكم فيها، لكن تستعد لها" },
];

/** Two rows, two columns: inside and outside the project, helping and hindering. */
export function SwotMatrix({
  content,
  onChange,
}: {
  content: Swot;
  onChange: (content: Swot) => void;
}) {
  return (
    <div className="space-y-5">
      {AXES.map((axis, row) => (
        <section key={axis.name} className="space-y-2">
          <h2 className="flex flex-wrap items-baseline gap-x-2 font-bold">
            {tr(axis.name)}
            <span className="text-sm font-normal text-muted-foreground">{tr(axis.note)}</span>
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {SWOT_BOXES.slice(row * 2, row * 2 + 2).map((box) => (
              <div
                key={box.id}
                className="relative flex min-h-44 flex-col overflow-hidden rounded-2xl border bg-card p-3 ps-5"
              >
                <span className={cn("absolute inset-y-0 start-0 w-1.5", box.mark)} aria-hidden />
                <h3 className="mb-2 px-1 font-bold">{tr(box.name)}</h3>
                <IdeaList
                  label={tr(box.name)}
                  ideas={content[box.id]}
                  onChange={(ideas) => onChange({ ...content, [box.id]: ideas })}
                  tint={box.tint}
                  hint={tr(box.question)}
                />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
