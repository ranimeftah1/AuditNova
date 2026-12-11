import type { DocumentCategory } from "@/lib/documents.functions";
import { trDeep } from "@/lib/tr";

export const CATEGORY_LABELS: Record<DocumentCategory, string> = trDeep({
  legal: "قانونية",
  tax: "جبائية",
  social: "اجتماعية (CNAS/CASNOS)",
  financial: "مالية",
  contract: "عقود",
  ip: "ملكية فكرية",
  other: "أخرى",
});
