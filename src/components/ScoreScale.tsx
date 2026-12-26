import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

/** One question marked from 1 to 5. Nothing is chosen in advance: a score comes from answers only. */
export function ScoreScale({
  name,
  label,
  value,
  onChange,
  missing,
}: {
  name: string;
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
  missing: boolean;
}) {
  return (
    <fieldset aria-invalid={missing || undefined} className="space-y-2">
      <legend className="text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className={cn(
              "flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border tabular-nums focus-within:ring-2 focus-within:ring-ring",
              value === n
                ? "border-primary bg-primary text-primary-foreground"
                : missing
                  ? "border-destructive"
                  : "hover:bg-muted",
            )}
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
            />
            {n}
          </label>
        ))}
        {missing && <span className="text-sm text-destructive">{tr("اختر درجة")}</span>}
      </div>
    </fieldset>
  );
}

export const SCALE_HINT = "1 غير موجود، 3 موجود جزئياً، 5 مكتوب ومطبّق.";
