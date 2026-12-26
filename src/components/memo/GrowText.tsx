import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** A text box as tall as its text, or its hint: a hidden copy sets the height. */
export const GrowText = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string; boxClassName?: string }
>(({ value, placeholder, className, boxClassName, ...props }, ref) => (
  <div
    data-text={value || placeholder}
    dir={value ? "auto" : undefined}
    className={cn(
      "grid after:invisible after:whitespace-pre-wrap after:break-words after:content-[attr(data-text)_'_'] after:[grid-area:1/1]",
      boxClassName,
    )}
  >
    <textarea
      ref={ref}
      rows={1}
      dir={value ? "auto" : undefined}
      value={value}
      placeholder={placeholder}
      className={cn(
        "w-full min-w-0 resize-none overflow-hidden bg-transparent [font:inherit] [grid-area:1/1] placeholder:text-muted-foreground focus:outline-none",
        className,
      )}
      {...props}
    />
  </div>
));
GrowText.displayName = "GrowText";
