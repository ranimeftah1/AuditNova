import { tr } from "@/lib/tr";
/**
 * Server-side validation (zod) errors reach the browser as a JSON array in
 * `error.message`. This turns them into one readable Arabic sentence.
 */
type ZodIssueLike = {
  code?: string;
  minimum?: number;
  maximum?: number;
  path?: (string | number)[];
};

export function friendlyFormError(error: unknown, labels: Record<string, string>): string {
  const message = error instanceof Error ? error.message : String(error);
  let issues: ZodIssueLike[];
  try {
    const parsed: unknown = JSON.parse(message);
    if (!Array.isArray(parsed)) return message;
    issues = parsed as ZodIssueLike[];
  } catch {
    return message;
  }

  const parts = issues.map((issue) => {
    const field = String(issue.path?.[0] ?? "");
    const label = labels[field] ?? field;
    if (issue.code === "too_small" && typeof issue.minimum === "number") {
      return tr("{{v0}}: {{v1}} أحرف على الأقل", { v0: label, v1: issue.minimum });
    }
    if (issue.code === "too_big" && typeof issue.maximum === "number") {
      return tr("{{v0}}: {{v1}} حرف كحد أقصى", { v0: label, v1: issue.maximum });
    }
    return tr("{{v0}}: قيمة غير صالحة", { v0: label });
  });
  return parts.length
    ? tr("يرجى تصحيح الحقول التالية — {{v0}}", { v0: parts.join("، ") })
    : message;
}

/** Fields shorter than their minimum length, as a readable sentence (or null when all are fine). */
export function missingFields(
  fields: { label: string; value: string; min: number }[],
): string | null {
  const short = fields.filter((f) => f.value.trim().length < f.min);
  if (!short.length) return null;
  return tr("يرجى إكمال الحقول التالية — {{v0}}", {
    v0: short.map((f) => `${f.label} (${f.min} أحرف على الأقل)`).join("، "),
  });
}
