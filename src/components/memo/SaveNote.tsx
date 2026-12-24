import { Check, CloudOff, Loader2 } from "lucide-react";
import type { SaveState } from "@/hooks/use-drafts";
import { tr } from "@/lib/tr";

/** Says whether what is on the screen is saved. */
export function SaveNote({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <p role="status" className="flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground">
      {state === "saving" && (
        <>
          <Loader2 className="h-4 w-4 animate-spin" /> {tr("يُحفظ…")}
        </>
      )}
      {state === "saved" && (
        <>
          <Check className="h-4 w-4 text-success" /> {tr("محفوظ")}
        </>
      )}
      {state === "failed" && (
        <>
          <CloudOff className="h-4 w-4 text-destructive" />
          {tr("لم يُحفظ بعد، سنحاول من جديد.")}
          <button type="button" className="font-semibold text-primary underline" onClick={onRetry}>
            {tr("احفظ الآن")}
          </button>
        </>
      )}
    </p>
  );
}
