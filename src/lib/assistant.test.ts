import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateObject = vi.fn();
const resolveChatModel = vi.fn(() => ({ model: "test" }));
vi.mock("ai", () => ({ generateObject }));
vi.mock("@/lib/ai-model.server", () => ({ resolveChatModel }));

const { askAssistant } = await import("@/lib/assistant.server");
const shape = z.object({ score: z.number().int().min(0).max(100), summary: z.string() });

describe("askAssistant", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  afterEach(() => vi.clearAllMocks());

  it("returns the answer as it came", async () => {
    generateObject.mockResolvedValueOnce({ object: { score: 72, summary: "جيد" } });
    expect(await askAssistant("test", shape, "?")).toEqual({ score: 72, summary: "جيد" });
  });

  it("returns nothing, and no made-up score, when the assistant fails", async () => {
    generateObject.mockRejectedValueOnce(new Error("quota"));
    expect(await askAssistant("test", shape, "?")).toBeNull();
  });

  it("returns nothing without a key", async () => {
    resolveChatModel.mockImplementationOnce(() => {
      throw new Error("no key");
    });
    expect(await askAssistant("test", shape, "?")).toBeNull();
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("refuses an answer in the wrong shape", async () => {
    generateObject.mockResolvedValueOnce({ object: { score: 900, summary: "?" } });
    expect(await askAssistant("test", shape, "?")).toBeNull();
  });
});
