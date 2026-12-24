import { useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { GrowText } from "@/components/memo/GrowText";
import { splitIdeas } from "@/lib/memo/content";
import { cn } from "@/lib/utils";
import { tr } from "@/lib/tr";

const MAX = 30;

/** Short ideas, one card each: write, press Enter, write the next one. */
export function IdeaList({
  label,
  ideas,
  onChange,
  tint,
  hint,
  numbered = false,
  wide = false,
}: {
  label: string;
  ideas: string[];
  onChange: (ideas: string[]) => void;
  /** Background of each card, from the colour of its box. */
  tint: string;
  /** Shown while the box is empty. */
  hint?: string;
  numbered?: boolean;
  /** Two cards side by side where the box is wide. */
  wide?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  const add = (text: string) => {
    const more = splitIdeas(text);
    if (more.length) onChange([...ideas, ...more].slice(0, MAX));
    setDraft("");
  };
  const edit = (i: number, text: string) => onChange(ideas.map((x, j) => (j === i ? text : x)));
  const remove = (i: number) => onChange(ideas.filter((_, j) => j !== i));

  return (
    <div className="flex flex-1 flex-col gap-1.5">
      {ideas.length > 0 && (
        <ul aria-label={label} className={cn("grid items-start gap-1.5", wide && "sm:grid-cols-2")}>
          {ideas.map((idea, i) => (
            <li
              key={i}
              className={cn(
                "group flex items-start gap-1 rounded-lg py-1.5 pe-1 ps-2.5 text-sm leading-relaxed focus-within:ring-2 focus-within:ring-ring",
                tint,
              )}
            >
              {numbered && <span className="font-semibold tabular-nums">{i + 1}.</span>}
              <GrowText
                aria-label={tr("{{v0}}، الفكرة {{v1}}", { v0: label, v1: i + 1 })}
                boxClassName="min-w-0 flex-1"
                maxLength={1000}
                value={idea}
                onChange={(e) => edit(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    input.current?.focus();
                  }
                  if (e.key === "Backspace" && !idea) {
                    e.preventDefault();
                    remove(i);
                    input.current?.focus();
                  }
                }}
                onBlur={() => !idea.trim() && remove(i)}
              />
              <button
                type="button"
                aria-label={tr("احذف: {{v0}}", { v0: idea })}
                onClick={() => remove(i)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-foreground/10 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-70"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {ideas.length < MAX && (
        <div className="flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-sm leading-relaxed text-foreground focus-within:bg-muted focus-within:ring-2 focus-within:ring-ring hover:bg-muted/60">
          <Plus className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <GrowText
            ref={input}
            aria-label={tr("أضف إلى {{v0}}", { v0: label })}
            placeholder={ideas.length === 0 && hint ? hint : tr("أضف فكرة")}
            boxClassName="min-w-0 flex-1"
            maxLength={4000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                add(draft);
              }
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (!text.includes("\n")) return;
              e.preventDefault();
              add(`${draft}${text}`);
            }}
            onBlur={() => draft.trim() && add(draft)}
          />
        </div>
      )}
    </div>
  );
}
