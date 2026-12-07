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
      return `${label}: ${issue.minimum} أحرف على الأقل`;
    }
    if (issue.code === "too_big" && typeof issue.maximum === "number") {
      return `${label}: ${issue.maximum} حرف كحد أقصى`;
    }
    return `${label}: قيمة غير صالحة`;
  });
  return parts.length ? `يرجى تصحيح الحقول التالية — ${parts.join("، ")}` : message;
}

/** Fields shorter than their minimum length, as a readable sentence (or null when all are fine). */
export function missingFields(
  fields: { label: string; value: string; min: number }[],
): string | null {
  const short = fields.filter((f) => f.value.trim().length < f.min);
  if (!short.length) return null;
  return `يرجى إكمال الحقول التالية — ${short
    .map((f) => `${f.label} (${f.min} أحرف على الأقل)`)
    .join("، ")}`;
}
