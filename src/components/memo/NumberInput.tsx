import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const group = (n: number) => (n ? new Intl.NumberFormat("fr-FR").format(n) : "");

/** Reads "8 400 000", "8.400.000", "1,5" and Arabic digits. */
export function parseAmount(raw: string): number {
  const digits = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[^\d.,]/g, "");
  // One separator is a decimal point before one or two digits ("1,5"), and wherever
  // it cannot group thousands ("0,125", "1234.567"). The rest is grouping.
  const decimal =
    digits.match(/^(\d+)[.,](\d{1,2})$/) ?? digits.match(/^(0+|\d{4,})[.,](\d+)$/);
  const n = decimal ? Number(`${decimal[1]}.${decimal[2]}`) : Number(digits.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? Math.min(n, 1e9 * 1000) : 0;
}

/** An amount shown in groups of three digits, and as plain digits while it is typed. */
export function NumberInput({
  value,
  onChange,
  className,
  max,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type" | "max"> & {
  value: number;
  onChange: (n: number) => void;
  max?: number;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <Input
      {...props}
      inputMode="decimal"
      dir="ltr"
      placeholder="0"
      className={cn("px-2 text-right tabular-nums rtl:text-left", className)}
      value={typing ?? group(value)}
      onFocus={() => setTyping(value ? String(value) : "")}
      onBlur={() => setTyping(null)}
      onChange={(e) => {
        setTyping(e.target.value);
        const n = parseAmount(e.target.value);
        onChange(max !== undefined ? Math.min(n, max) : n);
      }}
    />
  );
}
