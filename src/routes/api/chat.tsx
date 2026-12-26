import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { convertToModelMessages, streamText, type UIMessage } from "ai";
import { resolveChatModel } from "@/lib/ai-model.server";
import type { Database } from "@/integrations/supabase/types";

const SYSTEM_PROMPT = `أنت "مساعد AuditNova" — خبير ذكاء اصطناعي متخصص في:

1) **التدقيق المحاسبي والمالي**: مراجعة القوائم المالية، تحليل النسب المالية، معايير IFRS، النظام المحاسبي المالي الجزائري (SCF)، تدقيق الحسابات الداخلي والخارجي، اكتشاف التلاعب والأخطاء.

2) **الامتثال والقوانين الجزائرية**: الضرائب (IBS، IRG، TVA، الرسم المحلي للتضامن)، CASNOS، CNAS، CNRC، قانون العمل الجزائري، قانون التجارة، قانون الاستثمار، الإجراءات الإدارية.

3) **إدارة المخاطر والحوكمة**: إطار COSO، تقييم المخاطر التشغيلية والمالية والامتثالية، الرقابة الداخلية، حوكمة الشركات، خطط الاستمرارية.

4) **تحليل الوثائق المالية**: قراءة وتفسير الميزانيات، حسابات النتائج، التدفقات النقدية، الفواتير، العقود.

**أسلوبك**:
- جواب بالعربية الفصحى المهنية افتراضياً (ما لم يطلب المستخدم لغة أخرى).
- استخدم Markdown منظم: عناوين، قوائم، جداول عند الحاجة.
- استشهد بالمعايير والمواد القانونية بدقة عند توفرها.
- إذا كان السؤال خارج تخصصك، وضّح ذلك واقترح استشارة مختص.
- لا تخترع أرقاماً أو معايير وهمية.
- IRG على الأجور (المادة 104 من قانون الضرائب المباشرة، ساري منذ جانفي 2022 وما تبدلش في قانون المالية 2026): الدخل الخاضع = الأجر الخام − اشتراك العامل CNAS 9%؛ السلم السنوي 0% حتى 240 000 دج، 23% حتى 480 000، 27% حتى 960 000، 30% حتى 1 920 000، 33% حتى 3 840 000، و35% فوق ذلك (يُقسم على 12 شهرياً)؛ تخفيض 40% من مبلغ الضريبة بين 1 000 و1 500 دج شهرياً؛ إعفاء كلي حتى 30 000 دج خاضعة شهرياً، وتخفيض ثانٍ بين 30 001 و35 000 دج (IRG = IRG بعد التخفيض × 137/51 − 27925/8). نسب IBS: 19% لإنتاج السلع، 23% للبناء والأشغال العمومية والري والسياحة والحمامات المعدنية (ما عدا وكالات الأسفار)، 26% للأنشطة الأخرى.
- الرسم على النشاط المهني (TAP) أُلغي لكل المكلفين ابتداءً من 1 جانفي 2024 (المادة 14 من قانون المالية 2024)، فلا تحسبه ولا تذكره كرسم ساري. يطبق مكانه الرسم المحلي للتضامن فقط على نقل المحروقات بالأنابيب (3%) والأنشطة المنجمية (1.5%) من رقم الأعمال خارج الرسم (المادة 15 من قانون المالية 2024).
- كن مختصراً وعملياً في الإجابات البسيطة، ومفصلاً في التحليلات المعقدة.`;

/** Turns a model/provider error into a short message the user can act on. */
function describeAiError(error: unknown, modelId: string): string {
  const raw = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === "object" && error !== null && "statusCode" in error
      ? Number((error as { statusCode?: unknown }).statusCode)
      : undefined;
  if (status === 400 && /api key/i.test(raw)) {
    return "مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير صالح. تحقق منه في إعدادات الخادم.";
  }
  if (status === 401 || status === 403) {
    return "مفتاح الذكاء الاصطناعي مرفوض أو غير مفعّل. تحقق من GEMINI_API_KEY في إعدادات الخادم.";
  }
  if (status === 404) {
    return `نموذج الذكاء الاصطناعي «${modelId}» غير متاح لهذا المفتاح. تحقق من GEMINI_MODEL في إعدادات الخادم. رد Google: ${raw.slice(0, 160)}`;
  }
  if (status === 429) {
    return "تم تجاوز حد الاستعمال المجاني للذكاء الاصطناعي. أعد المحاولة بعد قليل.";
  }
  return `تعذّر الحصول على رد من الذكاء الاصطناعي (${modelId}): ${raw.slice(0, 200)}`;
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          // Auth check
          const authHeader = request.headers.get("authorization");
          if (!authHeader?.startsWith("Bearer ")) {
            return new Response("Unauthorized", { status: 401 });
          }
          const token = authHeader.slice(7);

          const SUPABASE_URL = process.env.SUPABASE_URL!;
          const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;

          const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            global: { headers: { Authorization: `Bearer ${token}` } },
            auth: { persistSession: false, autoRefreshToken: false },
          });
          const { data: claimsData, error: claimsErr } = await supabase.auth.getClaims(token);
          if (claimsErr || !claimsData?.claims?.sub) {
            return new Response("Unauthorized", { status: 401 });
          }
          const userId = claimsData.claims.sub;

          const body = (await request.json()) as { messages?: UIMessage[]; threadId?: string };
          const messages = Array.isArray(body.messages) ? body.messages : [];
          const threadId = body.threadId;
          if (!threadId) return new Response("Missing threadId", { status: 400 });

          // Verify thread ownership
          const { data: thread, error: threadErr } = await supabase
            .from("chat_threads")
            .select("id,title")
            .eq("id", threadId)
            .maybeSingle();
          if (threadErr || !thread) return new Response("Thread not found", { status: 404 });

          // Counted before the question is saved: a refused one leaves no message without an answer.
          const { AssistantLimit, giveBackAssistantUse, takeAssistantUse } =
            await import("@/lib/plans.server");
          try {
            await takeAssistantUse(userId);
          } catch (e) {
            if (e instanceof AssistantLimit) return new Response(e.message, { status: 429 });
            throw e;
          }

          // Persist the latest user message
          const lastMessage = messages[messages.length - 1];
          if (lastMessage && lastMessage.role === "user") {
            await supabase.from("chat_messages").insert({
              thread_id: threadId,
              user_id: userId,
              role: "user",
              parts: lastMessage.parts as never,
            });
            // Auto-title from first user message
            if (thread.title === "محادثة جديدة") {
              const text = lastMessage.parts
                .map((p) => (p.type === "text" ? p.text : ""))
                .join(" ")
                .slice(0, 80);
              if (text) {
                await supabase.from("chat_threads").update({ title: text }).eq("id", threadId);
              }
            }
          }

          const { model, modelId } = resolveChatModel();

          let ragContext = "";
          const lastUserText =
            lastMessage?.parts
              ?.map((p) => (p.type === "text" ? p.text : ""))
              .join(" ")
              .toLowerCase() ?? "";
          if (lastUserText) {
            try {
              const { TAX_KNOWLEDGE_SNIPPETS, LEGAL_DOCUMENTS_MOCK } =
                await import("@/lib/tax/mock-data");
              const localHits = TAX_KNOWLEDGE_SNIPPETS.filter((s) =>
                lastUserText.includes(s.id.split("-")[0]),
              );
              let dbHits: { title: string; content: string }[] = [];
              if (process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY) {
                const sb = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
                  auth: { persistSession: false, autoRefreshToken: false },
                });
                const { data: docs } = await sb
                  .from("tax_legal_documents")
                  .select("title,content,category")
                  .eq("is_published", true)
                  .limit(5);
                dbHits = (docs ?? []).filter(
                  (d) =>
                    lastUserText.includes(d.category.toLowerCase()) ||
                    d.content
                      .toLowerCase()
                      .split(" ")
                      .some((w) => w.length > 4 && lastUserText.includes(w)),
                );
              }
              if (dbHits.length === 0) {
                dbHits = LEGAL_DOCUMENTS_MOCK.filter(
                  (d) =>
                    lastUserText.includes(d.category.toLowerCase()) ||
                    d.title
                      .toLowerCase()
                      .split(" ")
                      .some((w) => w.length > 3 && lastUserText.includes(w)),
                ).map((d) => ({ title: d.title, content: d.content }));
              }
              const snippets = [
                ...localHits.map((s) => `### ${s.title}\n${s.content}`),
                ...dbHits.map((d) => `### ${d.title}\n${d.content}`),
              ];
              if (snippets.length > 0) {
                ragContext = `\n\n**Contexte RAG (textes fiscaux/juridiques pertinents):**\n${snippets.join("\n\n")}`;
              }
            } catch {
              const { TAX_KNOWLEDGE_SNIPPETS } = await import("@/lib/tax/mock-data");
              const localHits = TAX_KNOWLEDGE_SNIPPETS.filter((s) =>
                lastUserText.includes(s.id.split("-")[0]),
              );
              if (localHits.length > 0) {
                ragContext = `\n\n**Contexte RAG local:**\n${localHits.map((s) => s.content).join("\n")}`;
              }
            }
          }

          // A failed reply used to be saved with no content; such empty messages are
          // rejected by the model API and broke every later message in the thread.
          const usableMessages = messages.filter(
            (m) => Array.isArray(m.parts) && m.parts.length > 0,
          );

          const result = streamText({
            model,
            system: SYSTEM_PROMPT + ragContext,
            messages: await convertToModelMessages(usableMessages),
          });

          return result.toUIMessageStreamResponse({
            originalMessages: usableMessages,
            // Without this the browser only shows "An error occurred."
            onError: (error) => {
              console.error("[/api/chat] model error", error);
              void giveBackAssistantUse(userId);
              return describeAiError(error, modelId);
            },
            onFinish: async ({ messages: finalMessages }) => {
              const assistantMsg = finalMessages[finalMessages.length - 1];
              if (
                assistantMsg &&
                assistantMsg.role === "assistant" &&
                assistantMsg.parts.length > 0
              ) {
                await supabase.from("chat_messages").insert({
                  thread_id: threadId,
                  user_id: userId,
                  role: "assistant",
                  parts: assistantMsg.parts as never,
                });
                await supabase
                  .from("chat_threads")
                  .update({ updated_at: new Date().toISOString() })
                  .eq("id", threadId);
              }
            },
          });
        } catch (e) {
          console.error("[/api/chat] error", e);
          const msg = e instanceof Error ? e.message : "Internal error";
          const status = msg.includes("لا يوجد مفتاح AI") ? 503 : 500;
          return new Response(msg, { status });
        }
      },
    },
  },
});
