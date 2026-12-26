import type { z } from "zod";
import { AssistantLimit, counted } from "@/lib/plans.server";

/**
 * Every question the platform asks the assistant, except the chat, goes through
 * here: counted against the member's day, limited in time, and honest when no
 * answer comes back. A ready-made text or score in its place would be read as a
 * real analysis of the member's file.
 */

/** For results that come from the assistant alone: nothing is saved without its answer. */
export const NOTHING_SAVED =
  "لم يجب المساعد الآن، فلم نحفظ أي نتيجة. ما كتبته باقٍ في الصفحة: أعد المحاولة بعد قليل.";

/** For suggestions that fill a page the member can also write by hand. */
export const SILENT = "لم يجب المساعد الآن. ما كتبته محفوظ: أكمل بيدك أو حاول بعد قليل.";

const TIME_LIMIT = 45_000;

/**
 * One question answered in a fixed shape. Null when the assistant does not answer
 * (no key, daily quota, time-out, an answer in the wrong shape).
 *
 * `optional`: the page has a result of its own to show, so the member's daily
 * limit also gives null. Otherwise reaching it is said in so many words.
 */
export async function askAssistant<T>(
  userId: string,
  task: string,
  schema: z.ZodType<T>,
  prompt: string,
  { optional = false } = {},
): Promise<T | null> {
  try {
    return await counted(userId, async () => {
      const { generateObject } = await import("ai");
      const { resolveChatModel } = await import("@/lib/ai-model.server");
      const { object } = await generateObject({
        model: resolveChatModel().model,
        schema: schema as z.ZodType,
        prompt,
        abortSignal: AbortSignal.timeout(TIME_LIMIT),
      });
      return schema.parse(object);
    });
  } catch (e) {
    if (e instanceof AssistantLimit && !optional) throw e;
    console.error(`[assistant] ${task} not answered:`, e instanceof Error ? e.message : e);
    return null;
  }
}

/** One question answered in free text. Fails with words the member can read. */
export async function askForText(userId: string, task: string, prompt: string): Promise<string> {
  try {
    return await counted(userId, async () => {
      const { generateText } = await import("ai");
      const { resolveChatModel } = await import("@/lib/ai-model.server");
      const { text } = await generateText({
        model: resolveChatModel().model,
        prompt,
        abortSignal: AbortSignal.timeout(TIME_LIMIT),
      });
      if (!text.trim()) throw new Error("empty answer");
      return text;
    });
  } catch (e) {
    if (e instanceof AssistantLimit) throw e;
    console.error(`[assistant] ${task} not answered:`, e instanceof Error ? e.message : e);
    throw new Error(SILENT);
  }
}
