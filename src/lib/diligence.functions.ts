import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DD_ITEMS, DD_ITEM_BY_KEY, DD_STATUSES, DD_STATUS_LABELS } from "@/lib/diligence-checklist";

/**
 * Investor due diligence. The investor keeps one checklist per opportunity
 * (rows in dd_items, created on first open). For an opportunity that came
 * from a published listing, the investor can ask the startup for an item;
 * the startup answers from its documents vault, which shares the file with
 * the investor and marks the item as received.
 */

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function nameOf(id: string) {
  const db = await admin();
  const { data } = await db
    .from("profiles")
    .select("first_name,last_name")
    .eq("id", id)
    .maybeSingle();
  return `${data?.first_name ?? ""} ${data?.last_name ?? ""}`.trim() || "مستخدم";
}

/** The checklist of one opportunity, created on first open. */
export const getDiligence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ opportunityId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: opp, error: oErr } = await supabase
      .from("investment_opportunities")
      .select("id,company_name,sector,stage,status,listing_owner_id")
      .eq("id", data.opportunityId)
      .eq("user_id", userId)
      .maybeSingle();
    if (oErr) throw new Error(oErr.message);
    if (!opp) throw new Error("الفرصة غير موجودة");

    const { data: existing, error } = await supabase
      .from("dd_items")
      .select("item_key")
      .eq("opportunity_id", opp.id);
    if (error) throw new Error(error.message);
    const have = new Set((existing ?? []).map((r) => r.item_key));
    const missing = DD_ITEMS.filter((i) => !have.has(i.key));
    if (missing.length) {
      const { error: insErr } = await supabase
        .from("dd_items")
        .insert(
          missing.map((i) => ({ investor_id: userId, opportunity_id: opp.id, item_key: i.key })),
        );
      if (insErr) throw new Error(insErr.message);
    }

    const { data: items, error: iErr } = await supabase
      .from("dd_items")
      .select("id,item_key,status,note,requested_at,document_id,updated_at")
      .eq("opportunity_id", opp.id);
    if (iErr) throw new Error(iErr.message);

    // Titles of the documents the startup sent (visible to the investor through the share).
    const docIds = (items ?? []).map((i) => i.document_id).filter((x): x is string => !!x);
    const titles = new Map<string, string>();
    if (docIds.length) {
      const { data: docs } = await supabase.from("documents").select("id,title").in("id", docIds);
      for (const d of docs ?? []) titles.set(d.id, d.title);
    }

    return {
      opportunity: {
        id: opp.id,
        company_name: opp.company_name,
        sector: opp.sector,
        stage: opp.stage,
        status: opp.status,
        canRequest: Boolean(opp.listing_owner_id),
      },
      items: (items ?? []).map((i) => ({
        ...i,
        documentTitle: i.document_id ? (titles.get(i.document_id) ?? "مستند لم يعد متاحاً") : null,
      })),
    };
  });

export const updateDdItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(DD_STATUSES),
        note: z.string().max(2000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("dd_items")
      .update({ status: data.status, note: data.note })
      .eq("id", data.id)
      .eq("investor_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Ask the startup behind the listing for this item's document. */
export const requestDdDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: item, error } = await supabase
      .from("dd_items")
      .select("id,item_key,opportunity_id")
      .eq("id", data.id)
      .eq("investor_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!item) throw new Error("البند غير موجود");
    const { data: opp } = await supabase
      .from("investment_opportunities")
      .select("company_name,listing_owner_id")
      .eq("id", item.opportunity_id)
      .maybeSingle();
    if (!opp?.listing_owner_id) {
      throw new Error("هذه الفرصة لم تُضف من صفحة اكتشاف الشركات، فلا يمكن مراسلة المؤسسة من هنا.");
    }
    const { error: upErr } = await supabase
      .from("dd_items")
      .update({
        status: "requested",
        requested_from: opp.listing_owner_id,
        requested_at: new Date().toISOString(),
      })
      .eq("id", item.id);
    if (upErr) throw new Error(upErr.message);

    const label = DD_ITEM_BY_KEY.get(item.item_key)?.label ?? item.item_key;
    const investor = await nameOf(userId);
    const { notifyUser } = await import("@/lib/notify.server");
    await notifyUser({
      userId: opp.listing_owner_id,
      title: "طلب وثيقة من مستثمر",
      body: `${investor} يطلب «${label}» في إطار دراسة ملف ${opp.company_name}.`,
      link: "/dashboard/documents",
    });
    return { ok: true };
  });

/** Startup side: what investors asked me for. */
export const listDdRequestsForMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Row-level security returns only items requested from this user.
    const { data: items, error } = await context.supabase
      .from("dd_items")
      .select("id,item_key,status,requested_at,investor_id,opportunity_id,document_id")
      .eq("requested_from", context.userId)
      .order("requested_at", { ascending: false });
    if (error) throw new Error(error.message);
    if (!items?.length) return [];
    const db = await admin();
    const investorIds = [...new Set(items.map((i) => i.investor_id))];
    const { data: people } = await db
      .from("profiles")
      .select("id,first_name,last_name")
      .in("id", investorIds);
    const names = new Map(
      (people ?? []).map((p) => [p.id, `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim()]),
    );
    return items.map((i) => {
      const def = DD_ITEM_BY_KEY.get(i.item_key);
      return {
        id: i.id,
        label: def?.label ?? i.item_key,
        hint: def?.hint ?? "",
        docCategory: def?.docCategory ?? "other",
        status: i.status,
        statusLabel: DD_STATUS_LABELS[i.status as keyof typeof DD_STATUS_LABELS] ?? i.status,
        requestedAt: i.requested_at,
        investorName: names.get(i.investor_id) || "مستثمر",
        answered: Boolean(i.document_id),
      };
    });
  });

/** Startup side: answer a request with one of my documents (shares it). */
export const answerDdRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ itemId: z.string().uuid(), documentId: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: item, error } = await supabase
      .from("dd_items")
      .select("id,item_key,investor_id,requested_from")
      .eq("id", data.itemId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!item || item.requested_from !== userId) throw new Error("الطلب غير موجود");
    const { data: doc } = await supabase
      .from("documents")
      .select("id,title")
      .eq("id", data.documentId)
      .eq("owner_id", userId)
      .maybeSingle();
    if (!doc) throw new Error("المستند غير موجود");

    const { error: shareErr } = await supabase
      .from("document_shares")
      .upsert(
        { document_id: doc.id, owner_id: userId, shared_with: item.investor_id },
        { onConflict: "document_id,shared_with", ignoreDuplicates: true },
      );
    if (shareErr) throw new Error(shareErr.message);

    // The startup may not edit the investor's checklist directly: done here, scoped to this item.
    const db = await admin();
    const { error: upErr } = await db
      .from("dd_items")
      .update({ status: "received", document_id: doc.id })
      .eq("id", item.id)
      .eq("requested_from", userId);
    if (upErr) throw new Error(upErr.message);

    const label = DD_ITEM_BY_KEY.get(item.item_key)?.label ?? item.item_key;
    const company = await nameOf(userId);
    const { notifyUser } = await import("@/lib/notify.server");
    await notifyUser({
      userId: item.investor_id,
      title: "وثيقة جديدة في العناية الواجبة",
      body: `${company} أرسل «${doc.title}» ردّاً على طلب «${label}».`,
      link: "/dashboard/diligence",
      type: "success",
    });
    return { ok: true };
  });

/** A short risk memo written by the assistant from the checklist. */
export const diligenceMemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ opportunityId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: opp } = await supabase
      .from("investment_opportunities")
      .select("company_name,sector,stage,ticket_size_dzd,valuation_dzd,revenue_dzd,notes")
      .eq("id", data.opportunityId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!opp) throw new Error("الفرصة غير موجودة");
    const { data: items } = await supabase
      .from("dd_items")
      .select("item_key,status,note")
      .eq("opportunity_id", data.opportunityId);
    const lines = (items ?? []).map((i) => {
      const label = DD_ITEM_BY_KEY.get(i.item_key)?.label ?? i.item_key;
      const status = DD_STATUS_LABELS[i.status as keyof typeof DD_STATUS_LABELS] ?? i.status;
      return `- ${label}: ${status}${i.note ? ` (ملاحظة: ${i.note})` : ""}`;
    });
    const { generateText } = await import("ai");
    const { resolveChatModel } = await import("@/lib/ai-model.server");
    const { model } = resolveChatModel();
    const { text } = await generateText({
      model,
      prompt: `أنت محلل استثمار جزائري. اكتب مذكرة قصيرة (أقل من 250 كلمة) بالعربية عن حالة العناية الواجبة لشركة «${opp.company_name}» (${opp.sector ?? "قطاع غير محدد"}، مرحلة ${opp.stage ?? "غير محددة"}).
المبلغ المطلوب: ${opp.ticket_size_dzd ?? "؟"} دج، التقييم: ${opp.valuation_dzd ?? "؟"} دج، رقم الأعمال: ${opp.revenue_dzd ?? "؟"} دج.
حالة بنود العناية الواجبة:
${lines.join("\n")}
ملاحظات المستثمر: ${opp.notes ?? "لا توجد"}

المطلوب: 1) خلاصة في جملتين. 2) أهم المخاطر بناءً على البنود الناقصة أو التي فيها ملاحظات، مع الإشارة إلى القانون الجزائري عند اللزوم (السجل التجاري، الالتزامات الجبائية G50، CNAS/CASNOS). 3) الوثائق ذات الأولوية التي يجب طلبها. لا تخترع معلومات غير موجودة أعلاه.`,
    });
    return { memo: text };
  });
