import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseReading, READING_QUESTION, readingShape } from "@/lib/invoice-reading";
import { MAX_PAGES } from "@/lib/picture";

/** One page, as the browser shrinks it: about 400 KB, never more than this. */
const MAX_PAGE = 2_500_000;
/** Errors whose words are for the member; any other one is hidden behind a general sentence. */
class Told extends Error {}

/**
 * Reads the picture of an invoice. The pictures go to the host's own models and
 * nowhere else, and neither they nor the answer are kept: the member gets a form
 * to check, and only what they save is saved.
 */
export const readInvoicePicture = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        pages: z
          .array(z.string().max(MAX_PAGE).startsWith("data:image/jpeg;base64,"))
          .min(1)
          .max(MAX_PAGES),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { DailyShareSpent, readPictures, workersAi } = await import("@/lib/workers-ai.server");
    const { AssistantLimit, counted } = await import("@/lib/plans.server");
    const ai = workersAi();
    if (!ai) throw new Error("قراءة الصور غير متاحة الآن. اكتب الفاتورة بيدك.");
    try {
      return await counted(context.userId, async () => {
        const answer = await readPictures(ai, {
          pictures: data.pages,
          question: READING_QUESTION,
          name: "invoice",
          shape: readingShape(),
        });
        const reading = parseReading(answer);
        if (!reading) {
          throw new Told("لم نستطع قراءة هذه الصورة. صوّر الورقة كاملة، من فوقها وفي ضوء جيد.");
        }
        if (!reading.is_invoice) {
          throw new Told("هذه الورقة ليست فاتورة حسب ما ظهر لنا. اختر صورة فاتورة.");
        }
        return { reading };
      });
    } catch (e) {
      if (e instanceof Told || e instanceof AssistantLimit) throw new Error(e.message);
      if (e instanceof DailyShareSpent) {
        throw new Error("انتهت حصة قراءة الصور لهذا اليوم. تعود غداً، أو اكتب الفاتورة بيدك.");
      }
      console.error("[invoice reading]", e instanceof Error ? e.message : e);
      throw new Error("لم تصلنا نتيجة القراءة. لم يُحسب عليك شيء: حاول بعد قليل.");
    }
  });
