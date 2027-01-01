/**
 * The models Cloudflare runs next to the Worker. Used for what a member's own papers
 * hold: the picture stays with the host that already serves the site, is not kept,
 * and is not used to train models. The free plan gives a share of work each day.
 */
type AiBinding = { run(model: string, input: Record<string, unknown>): Promise<unknown> };

/** Reads pictures and answers in a fixed shape. The second one serves if the first is withdrawn. */
const VISION_MODELS = ["@cf/google/gemma-4-26b-a4b-it", "@cf/google/gemma-3-12b-it"];
const TIME_LIMIT = 60_000;

/** Null on a laptop, on another host, or before the binding is declared. */
export function workersAi(): AiBinding | null {
  // Nitro keeps the bindings of the Worker here.
  const env = (globalThis as { __env__?: { AI?: AiBinding } }).__env__;
  return typeof env?.AI?.run === "function" ? env.AI : null;
}

/** Today's free share is used up: it comes back at midnight, universal time. */
export class DailyShareSpent extends Error {}

const spent = (e: unknown) => /4006|neurons|daily free allocation/i.test(String(e));

/** The text of an answer, in either of the two shapes the models give. */
export function answerText(result: unknown): string {
  const r = result as {
    response?: unknown;
    choices?: { message?: { content?: unknown } }[];
  } | null;
  const content = r?.choices?.[0]?.message?.content ?? r?.response;
  if (typeof content === "string") return content;
  return content && typeof content === "object" ? JSON.stringify(content) : "";
}

/** Some pictures and one question, answered with JSON in the given shape. */
export async function readPictures(
  ai: AiBinding,
  {
    pictures,
    question,
    name,
    shape,
  }: { pictures: string[]; question: string; name: string; shape: Record<string, unknown> },
): Promise<string> {
  const input = {
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: question },
          ...pictures.map((url) => ({ type: "image_url", image_url: { url } })),
        ],
      },
    ],
    response_format: { type: "json_schema", json_schema: { name, schema: shape } },
    // The answer is copied from the paper: nothing to think about or to invent.
    chat_template_kwargs: { enable_thinking: false },
    temperature: 0,
    max_tokens: 3000,
  };
  let last: unknown;
  for (const model of VISION_MODELS) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        ai.run(model, input),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("time limit")), TIME_LIMIT);
        }),
      ]);
      const text = answerText(result);
      if (text) return text;
      last = new Error("empty answer");
    } catch (e) {
      if (spent(e)) throw new DailyShareSpent();
      last = e;
      console.error("[workers ai]", model, e instanceof Error ? e.message : e);
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}
