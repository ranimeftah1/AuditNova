import type { DocumentCategory } from "@/lib/documents.functions";

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  legal: "قانونية",
  tax: "جبائية",
  social: "اجتماعية (CNAS/CASNOS)",
  financial: "مالية",
  contract: "عقود",
  ip: "ملكية فكرية",
  other: "أخرى",
};
