import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const generateObject = vi.fn();
const generateText = vi.fn();
const resolveChatModel = vi.fn(() => ({ model: "test" }));
const rpc = vi.fn();
vi.mock("ai", () => ({ generateObject, generateText }));
vi.mock("@/lib/ai-model.server", () => ({ resolveChatModel }));
vi.mock("@/integrations/supabase/client.server", () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: null }) };
  return { supabaseAdmin: { from: () => query, rpc } };
});

const { askAssistant, askForText, SILENT } = await import("@/lib/assistant.server");
const shape = z.object({ score: z.number().int().min(0).max(100), summary: z.string() });
const calls = (name: string) => rpc.mock.calls.filter(([n]) => n === name).length;

describe("the assistant", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockResolvedValue({ data: true, error: null });
  afterEach(() => vi.clearAllMocks());

  it("returns the answer as it came, and counts it once", async () => {
    generateObject.mockResolvedValueOnce({ object: { score: 72, summary: "جيد" } });
    expect(await askAssistant("me", "test", shape, "?")).toEqual({ score: 72, summary: "جيد" });
    expect(calls("take_assistant_use")).toBe(1);
    expect(calls("return_assistant_use")).toBe(0);
  });

  it("returns nothing, no made-up score, and gives the question back when it fails", async () => {
    generateObject.mockRejectedValueOnce(new Error("quota"));
    expect(await askAssistant("me", "test", shape, "?")).toBeNull();
    expect(calls("return_assistant_use")).toBe(1);
  });

  it("returns nothing without a key", async () => {
    resolveChatModel.mockImplementationOnce(() => {
      throw new Error("no key");
    });
    expect(await askAssistant("me", "test", shape, "?")).toBeNull();
    expect(generateObject).not.toHaveBeenCalled();
  });

  it("refuses an answer in the wrong shape", async () => {
    generateObject.mockResolvedValueOnce({ object: { score: 900, summary: "?" } });
    expect(await askAssistant("me", "test", shape, "?")).toBeNull();
  });

  it("says that the day's limit is reached, without asking the model", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(askAssistant("me", "test", shape, "?")).rejects.toThrow("بلغت حد أسئلة المساعد");
    await expect(askForText("me", "test", "?")).rejects.toThrow("بلغت حد أسئلة المساعد");
    // A page with a result of its own goes on without the written part.
    expect(await askAssistant("me", "test", shape, "?", { optional: true })).toBeNull();
    expect(generateObject).not.toHaveBeenCalled();
    expect(calls("return_assistant_use")).toBe(0);
    rpc.mockResolvedValue({ data: true, error: null });
  });

  it("still answers when the count cannot be written", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "down" } });
    generateObject.mockResolvedValueOnce({ object: { score: 1, summary: "" } });
    expect(await askAssistant("me", "test", shape, "?")).toEqual({ score: 1, summary: "" });
  });

  it("gives words the member can read when a text does not come", async () => {
    generateText.mockResolvedValueOnce({ text: "  " });
    await expect(askForText("me", "test", "?")).rejects.toThrow(SILENT);
  });
});
