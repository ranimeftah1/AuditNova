import { AlertTriangle } from "lucide-react";
import { tr } from "@/lib/tr";

/** Why a run gave no result, next to its button. It stays until the next try. */
export function RunError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm"
    >
      <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" aria-hidden />
      {tr(error.message)}
    </p>
  );
}
