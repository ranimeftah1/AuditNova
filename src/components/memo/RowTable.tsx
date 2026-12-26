import { Plus, Trash2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/memo/NumberInput";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

type YearTuple = [number, number, number, number, number];
type Keys<R, V> = { [K in keyof R]: R[K] extends V ? K : never }[keyof R] & string;

export type Column<R> =
  | { kind: "text"; key: Keys<R, string>; label: string; hint?: string; maxLength?: number }
  | { kind: "number"; key: Keys<R, number>; label: string; min?: number; max?: number }
  | { kind: "years"; key: Keys<R, YearTuple>; max?: number }
  | { kind: "result"; label: string; of: (row: R) => ReactNode };

const WIDTH = {
  text: "minmax(9rem,1.6fr)",
  number: "minmax(6rem,8rem)",
  years: "repeat(5,minmax(4.75rem,1fr))",
  result: "minmax(6.5rem,8.5rem)",
};
const YEARS = [0, 1, 2, 3, 4] as const;
const yearLabel = (y: number) => tr("السنة {{v0}}", { v0: y + 1 });

/**
 * Rows to fill in. A table on a wide screen; on a narrow one each row becomes a
 * card with its labels, so nothing has to be scrolled sideways.
 */
export function RowTable<R extends object>({
  title,
  rows,
  columns,
  blank,
  onChange,
  addLabel,
  footer,
  max = 80,
}: {
  title: string;
  rows: R[];
  columns: Column<R>[];
  blank: () => R;
  onChange: (rows: R[]) => void;
  addLabel: string;
  footer?: ReactNode;
  max?: number;
}) {
  const set = (i: number, patch: Partial<R>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const cols = [...columns.map((c) => WIDTH[c.kind]), "2.25rem"].join(" ");
  const grid = "lg:grid lg:grid-cols-[var(--cols)] lg:items-center lg:gap-2";

  return (
    <div style={{ "--cols": cols } as CSSProperties} className="space-y-2">
      {rows.length > 0 && (
        <div
          className={cn("hidden px-1 text-xs font-semibold text-muted-foreground", grid)}
          aria-hidden
        >
          {columns.flatMap((c) =>
            c.kind === "years"
              ? YEARS.map((y) => <span key={`y${y}`}>{yearLabel(y)}</span>)
              : [<span key={c.label}>{c.label}</span>],
          )}
          <span />
        </div>
      )}
      <ul aria-label={title} className="space-y-3 lg:space-y-1.5">
        {rows.map((row, i) => (
          <li
            key={i}
            className={cn(
              "relative grid grid-cols-2 gap-x-2 gap-y-2.5 rounded-xl border p-3 pe-12 sm:grid-cols-5 lg:rounded-none lg:border-0 lg:p-0",
              grid,
            )}
          >
            {columns.map((c) => {
              if (c.kind === "years") {
                const values = row[c.key] as unknown as YearTuple;
                return YEARS.map((y) => (
                  <label key={`${c.key}${y}`} className="block">
                    <span className="mb-1 block text-xs text-muted-foreground lg:sr-only">
                      {yearLabel(y)}
                    </span>
                    <NumberInput
                      value={values[y]}
                      max={c.max}
                      onChange={(n) =>
                        set(i, {
                          [c.key]: values.map((v, j) => (j === y ? n : v)),
                        } as Partial<R>)
                      }
                    />
                  </label>
                ));
              }
              if (c.kind === "result") {
                return (
                  <p
                    key={c.label}
                    className="col-span-2 self-end pb-2 text-sm tabular-nums lg:col-span-1 lg:self-center lg:pb-0"
                  >
                    <span className="me-1 text-xs text-muted-foreground lg:sr-only">{c.label}</span>
                    <strong className="font-semibold">{c.of(row)}</strong>
                  </p>
                );
              }
              return (
                <label
                  key={c.key}
                  className={cn(
                    "block",
                    c.kind === "text" && "col-span-2 sm:col-span-5 lg:col-span-1",
                  )}
                >
                  <span className="mb-1 block text-xs text-muted-foreground lg:sr-only">
                    {c.label}
                  </span>
                  {c.kind === "text" ? (
                    <Input
                      dir="auto"
                      maxLength={c.maxLength ?? 120}
                      placeholder={c.hint}
                      value={row[c.key] as unknown as string}
                      onChange={(e) => set(i, { [c.key]: e.target.value } as Partial<R>)}
                    />
                  ) : (
                    <NumberInput
                      value={row[c.key] as unknown as number}
                      max={c.max}
                      onChange={(n) => set(i, { [c.key]: Math.max(n, c.min ?? 0) } as Partial<R>)}
                    />
                  )}
                </label>
              );
            })}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={tr("احذف السطر {{v0}} من {{v1}}", { v0: i + 1, v1: title })}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
              className="absolute end-1.5 top-2 text-muted-foreground lg:static"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {rows.length < max && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange([...rows, blank()])}
          >
            <Plus className="me-1 h-4 w-4" /> {addLabel}
          </Button>
        )}
        {footer}
      </div>
    </div>
  );
}
