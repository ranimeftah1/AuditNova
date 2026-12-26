import type { z } from "zod";

/**
 * One question to the assistant, answered in a fixed shape.
 *
 * Returns null when it does not answer (no key, daily quota, time-out, an answer
 * in the wrong shape). Callers then say so: a ready-made text or score in its
 * place would be read as a real analysis of the member's file.
 */
export async function askAssistant<T>(
  task: string,
  schema: z.ZodType<T>,
  prompt: string,
): Promise<T | null> {
  try {
    const { generateObject } = await import("ai");
    const { resolveChatModel } = await import("@/lib/ai-model.server");
    const { model } = resolveChatModel();
    const { object } = await generateObject({
      model,
      schema: schema as z.ZodType,
      prompt,
      abortSignal: AbortSignal.timeout(45_000),
    });
    return schema.parse(object);
  } catch (e) {
    console.error(`[assistant] ${task} not answered:`, e instanceof Error ? e.message : e);
    return null;
  }
}

/** For results that come from the assistant alone: nothing is saved without its answer. */
export const NOTHING_SAVED =
  "لم يجب المساعد الآن، فلم نحفظ أي نتيجة. ما كتبته باقٍ في الصفحة: أعد المحاولة بعد قليل.";
