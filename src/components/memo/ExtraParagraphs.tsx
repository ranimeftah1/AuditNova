import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GrowText } from "@/components/memo/GrowText";
import { tr } from "@/lib/tr";

type Extra = { title: string; text: string };

/** Paragraphs of a draft written before the new tools: kept until the member moves or deletes them. */
export function ExtraParagraphs({
  extra,
  onChange,
}: {
  extra: Extra[];
  onChange: (extra: Extra[]) => void;
}) {
  if (!extra.length) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-dashed p-4">
      <div>
        <h2 className="font-bold">{tr("من مسودتك السابقة")}</h2>
        <p className="text-sm text-muted-foreground">
          {tr("انقل منها ما تحتاجه إلى الخانات، ثم احذفها. ما يبقى هنا يُطبع مع المذكرة.")}
        </p>
      </div>
      <ul className="space-y-3">
        {extra.map((p, i) => (
          <li key={i} className="flex items-start gap-2 rounded-xl bg-muted/60 p-3">
            <div className="min-w-0 flex-1 space-y-1">
              {p.title && (
                <p className="text-sm font-semibold">
                  <bdi>{tr(p.title)}</bdi>
                </p>
              )}
              <GrowText
                aria-label={p.title || tr("فقرة")}
                boxClassName="text-sm leading-relaxed"
                maxLength={12000}
                value={p.text}
                onChange={(e) =>
                  onChange(extra.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))
                }
              />
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label={tr("احذف الفقرة: {{v0}}", { v0: p.title })}
              onClick={() => onChange(extra.filter((_, j) => j !== i))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
