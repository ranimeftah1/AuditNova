import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { COMPANY_TAX_COLUMNS, companyTaxOf } from "@/lib/company-tax";
import { resolveOwner } from "@/lib/tax.functions";
import { dbFail } from "@/lib/tax/db-error";
import { agendaOf, pressing, type CompanyCalendar } from "@/lib/tax/deadlines";

type Db = SupabaseClient<Database>;

/** Today in Algeria, where the deadlines are. */
export const algiersToday = () => new Date(Date.now() + 3_600_000).toISOString().slice(0, 10);

/** The cards and the ticks of some companies, read with the rights of the caller. */
export async function readCalendars(db: Db, owners: string[]): Promise<CompanyCalendar[]> {
  if (!owners.length) return [];
  const [cards, marks] = await Promise.all([
    db
      .from("companies")
      .select(`user_id,legal_name,trade_name,created_at,${COMPANY_TAX_COLUMNS}`)
      .in("user_id", owners),
    db
      .from("deadline_marks")
      .select("user_id,key,done_on")
      .in("user_id", owners)
      .order("done_on", { ascending: false })
      .limit(1000),
  ]);
  for (const r of [cards, marks]) if (r.error) dbFail(r.error.message);
  return (cards.data ?? []).map((c) => ({
    ownerId: c.user_id,
    name: c.trade_name || c.legal_name,
    profile: companyTaxOf(c).profile,
    since: c.created_at.slice(0, 10),
    marks: (marks.data ?? [])
      .filter((m) => m.user_id === c.user_id)
      .map(({ key, done_on }) => ({ key, done_on })),
  }));
}

/** How many dates of one company are late or due within ten days. */
export async function countPressing(db: Db, owner: string): Promise<number> {
  const [card] = await readCalendars(db, [owner]);
  return card ? pressing(agendaOf(card, algiersToday(), 10).items).length : 0;
}

/** The companies whose files an accountant holds. */
async function clientsOf(db: Db, userId: string): Promise<string[]> {
  const { data, error } = await db
    .from("client_access")
    .select("enterprise_id")
    .eq("professional_id", userId)
    .eq("status", "active");
  if (error) dbFail(error.message);
  return (data ?? []).map((r) => r.enterprise_id);
}

/**
 * The calendar of my company or of the client whose file is open, and, for an
 * accountant, those of every client. The dates themselves are computed on the page.
 */
export const getDeadlines = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({ ownerId: z.string().uuid().optional(), clients: z.boolean().optional() })
      .parse(d ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.clients) {
      const ids = await clientsOf(supabase, userId);
      const calendars = await readCalendars(supabase, ids);
      return { calendars, withoutCard: ids.length - calendars.length };
    }
    const owner = await resolveOwner(context, data.ownerId);
    return { calendars: await readCalendars(supabase, [owner]), withoutCard: 0 };
  });

/** Ticks a date as done, hides a kind of date, or takes either back. */
export const markDeadline = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        ownerId: z.string().uuid().optional(),
        key: z.string().regex(/^[a-z0-9-]{3,40}$/),
        on: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const owner = await resolveOwner(context, data.ownerId);
    const { error } = data.on
      ? await supabase
          .from("deadline_marks")
          .upsert(
            { user_id: owner, key: data.key, done_on: algiersToday(), done_by: userId },
            { onConflict: "user_id,key" },
          )
      : await supabase.from("deadline_marks").delete().eq("user_id", owner).eq("key", data.key);
    if (error) dbFail(error.message);
    return { ok: true };
  });
