import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { tr } from "@/lib/tr";

const now = () => new Date(Date.now() + 3_600_000);

/** The year being closed: the last one until the spring returns are over, then this one. */
export const yearToFile = () => {
  const d = now();
  return d.getUTCMonth() < 5 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
};
export const thisYear = () => now().getUTCFullYear();

export function YearSelect({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const y = thisYear();
  const years = [...new Set([y + 1, y, y - 1, y - 2, y - 3, year])].sort((a, b) => b - a);
  return (
    <Select value={String(year)} onValueChange={(v) => v && onChange(Number(v))}>
      <SelectTrigger className="w-28" aria-label={tr("السنة")}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {years.map((x) => (
          <SelectItem key={x} value={String(x)}>
            {x}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
