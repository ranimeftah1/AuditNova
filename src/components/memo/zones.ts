import type { BmcZone } from "@/lib/bmc";
import type { MemoContent } from "@/lib/memo/content";

/** One colour for each side of the canvas: a solid mark, and a pale card. */
export const ZONES: Record<BmcZone, { mark: string; tint: string; name: string }> = {
  value: { mark: "bg-primary", tint: "bg-primary/10", name: "القيمة" },
  customers: { mark: "bg-emerald-500", tint: "bg-emerald-500/15", name: "الزبائن" },
  operations: { mark: "bg-amber-500", tint: "bg-amber-500/15", name: "التشغيل" },
  money: { mark: "bg-violet-500", tint: "bg-violet-500/15", name: "المال" },
};

type SwotKey = Exclude<keyof MemoContent["swot"], "extra">;

export const SWOT_BOXES: {
  id: SwotKey;
  name: string;
  question: string;
  mark: string;
  tint: string;
}[] = [
  {
    id: "strengths",
    name: "نقاط القوة",
    question: "ما الذي تملكه أو تتقنه أحسن من غيرك؟",
    mark: "bg-emerald-500",
    tint: "bg-emerald-500/15",
  },
  {
    id: "weaknesses",
    name: "نقاط الضعف",
    question: "ما الذي ينقصك اليوم؟",
    mark: "bg-amber-500",
    tint: "bg-amber-500/15",
  },
  {
    id: "opportunities",
    name: "الفرص",
    question: "ما الذي يتغيّر حولك ويخدم المشروع؟",
    mark: "bg-primary",
    tint: "bg-primary/10",
  },
  {
    id: "threats",
    name: "التهديدات",
    question: "ما الذي قد يوقف المشروع من خارجه؟",
    mark: "bg-rose-500",
    tint: "bg-rose-500/15",
  },
];
