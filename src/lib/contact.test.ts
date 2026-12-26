import { describe, expect, it } from "vitest";
import {
  CONTACT_LIMITS,
  contactKeepSince,
  contactLimit,
  contactProblems,
  contactSchema,
} from "@/lib/contact-rules";

const good = { name: "سارة", email: "sara@example.com", message: "أريد معرفة السعر من فضلكم" };

describe("contact page", () => {
  it("accepts a normal message and cleans it", () => {
    expect(contactProblems(good)).toEqual([]);
    const saved = contactSchema.parse({
      ...good,
      name: "  سارة ",
      email: " Sara@Example.com ",
      locale: "fr",
    });
    expect(saved).toMatchObject({ name: "سارة", email: "sara@example.com", locale: "fr" });
  });

  it("names the fields to correct, in the order of the page", () => {
    expect(contactProblems({ name: "", email: "", message: "" })).toEqual([
      "name",
      "email",
      "message",
    ]);
    expect(contactProblems({ ...good, email: "sara@" })).toEqual(["email"]);
    expect(contactProblems({ ...good, message: "         x         " })).toEqual(["message"]);
    expect(contactProblems({ ...good, message: "ا".repeat(2001) })).toEqual(["message"]);
  });

  it("falls back to Arabic for an unknown language", () => {
    expect(contactSchema.parse({ ...good, locale: "xx" }).locale).toBe("ar");
  });

  it("stops one address after its daily messages, and floods after the hourly limit", () => {
    expect(contactLimit({ byAddressToday: 2, lastHour: 2 })).toBeNull();
    expect(contactLimit({ byAddressToday: CONTACT_LIMITS.perAddressPerDay, lastHour: 3 })).toBe(
      "address",
    );
    expect(contactLimit({ byAddressToday: 0, lastHour: CONTACT_LIMITS.perHour })).toBe("hour");
  });

  it("keeps messages twelve months", () => {
    expect(contactKeepSince(new Date("2026-12-26T10:00:00Z"))).toBe("2025-12-26T10:00:00.000Z");
  });
});
