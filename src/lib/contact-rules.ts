import { z } from "zod";

/** What the contact page accepts. Used by the page (messages at the fields) and by the server. */

export const CONTACT_LIMITS = {
  name: { min: 2, max: 100 },
  email: { min: 3, max: 255 },
  message: { min: 10, max: 2000 },
  /** Messages one address may send in a day. */
  perAddressPerDay: 3,
  /** Messages the page takes in an hour, all addresses together (robots). */
  perHour: 60,
  /** Messages are erased after this time; the privacy policy says so. */
  keepMonths: 12,
} as const;

/** Said for any failure: the text stays in the page, nothing was saved. */
export const CONTACT_NOT_SENT = "ما كتبته باقٍ في الصفحة. أعد المحاولة بعد قليل.";

export const contactSchema = z.object({
  name: z.string().trim().min(CONTACT_LIMITS.name.min).max(CONTACT_LIMITS.name.max),
  email: z.string().trim().toLowerCase().max(CONTACT_LIMITS.email.max).email(),
  message: z.string().trim().min(CONTACT_LIMITS.message.min).max(CONTACT_LIMITS.message.max),
  locale: z.enum(["ar", "fr", "en"]).catch("ar"),
  /** Hidden from people; robots fill it. */
  website: z.string().max(500).optional(),
});

export type ContactField = "name" | "email" | "message";

/** The fields to correct, in the order they appear on the page. */
export function contactProblems(values: Record<ContactField, string>): ContactField[] {
  const result = contactSchema.safeParse({ ...values, locale: "ar" });
  if (result.success) return [];
  const wrong = new Set(result.error.issues.map((issue) => String(issue.path[0])));
  return (["name", "email", "message"] as const).filter((field) => wrong.has(field));
}

/** Which limit stops a new message, if any. */
export function contactLimit(sent: {
  byAddressToday: number;
  lastHour: number;
}): "address" | "hour" | null {
  if (sent.byAddressToday >= CONTACT_LIMITS.perAddressPerDay) return "address";
  if (sent.lastHour >= CONTACT_LIMITS.perHour) return "hour";
  return null;
}

/** Messages older than this are erased. */
export function contactKeepSince(now = new Date()): string {
  const since = new Date(now);
  since.setUTCMonth(since.getUTCMonth() - CONTACT_LIMITS.keepMonths);
  return since.toISOString();
}
