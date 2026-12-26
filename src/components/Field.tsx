import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** A label, its field, and under it the error or a line of help. */
export function Field({
  id,
  label,
  name,
  error,
  help,
  className,
  children,
}: {
  id: string;
  label: string;
  /** The label of a repeated line, shown on a phone where the columns are stacked. */
  name?: string;
  error?: string | false;
  help?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    // A column with a gap: the hidden select of a list adds no space under it.
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {(label || name) && (
        <Label htmlFor={id} className={label ? undefined : "sm:hidden"}>
          {label || name}
        </Label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        help && <p className="text-sm text-muted-foreground">{help}</p>
      )}
    </div>
  );
}
