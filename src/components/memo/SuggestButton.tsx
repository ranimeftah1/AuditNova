import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tr } from "@/lib/tr";

/** Asks the assistant for the boxes that are still empty; hidden once there are none. */
export function SuggestButton({
  full,
  ready,
  pending,
  onSuggest,
}: {
  full: boolean;
  /** The project has a name and a description to work from. */
  ready: boolean;
  pending: boolean;
  onSuggest: () => void;
}) {
  if (full) return null;
  return (
    <div className="space-y-1 md:text-end">
      <Button variant="outline" disabled={pending || !ready} onClick={onSuggest}>
        {pending ? (
          <Loader2 className="me-1 h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="me-1 h-4 w-4 text-primary" />
        )}
        {pending ? tr("المساعد يكتب…") : tr("اقترح للخانات الفارغة")}
      </Button>
      <p className="text-xs text-muted-foreground">
        {!ready
          ? tr("اكتب وصف المشروع أولاً ليعمل المساعد.")
          : pending
            ? tr("قد يأخذ نصف دقيقة.")
            : tr("لا يمسّ ما كتبته. راجع أرقامه قبل إيداع المذكرة.")}
      </p>
    </div>
  );
}
