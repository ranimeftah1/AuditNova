import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  enterprise: "bg-blue-700",
  professional: "bg-secondary",
  investor: "bg-violet-700",
  academic: "bg-emerald-700",
};

const initial = (name: string) => name.replace(/^(SARL|EURL|SPA|SNC)\s+/i, "").charAt(0) || "؟";

/** Round initial of a member, coloured by account type. Decorative: the name is always written nearby. */
export function PersonAvatar({
  name,
  accountType = "professional",
  className,
}: {
  name: string;
  accountType?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-bold text-white",
        TONE[accountType] ?? TONE.professional,
        className,
      )}
    >
      {initial(name)}
    </span>
  );
}
