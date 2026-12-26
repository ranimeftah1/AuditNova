import { num } from "@/lib/dz";
import { cn } from "@/lib/utils";

export type SumLine = { label: string; amount: number; strong?: boolean; note?: string };

/** Amounts under each other, as on a return. */
export function Lines({ lines }: { lines: SumLine[] }) {
  return (
    <dl className="tabular-nums">
      {lines.map((l) => (
        <div
          key={l.label}
          className={cn(
            "flex items-baseline justify-between gap-4 border-t py-2 first:border-t-0",
            l.strong && "font-bold",
          )}
        >
          <dt>
            {l.label}
            {l.note && (
              <span className="block text-sm font-normal text-muted-foreground">{l.note}</span>
            )}
          </dt>
          <dd className="whitespace-nowrap">
            <bdi dir="ltr">{num(l.amount)}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
