import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Erases what a student recorded for training. Their journal lines go with the entries. */
export async function eraseTraining(db: SupabaseClient<Database>, userId: string) {
  // One after the other: deleting an invoice may still rewrite its entry.
  for (const table of [
    // First, or a closed month would keep its papers. Payments go with their invoice.
    "month_closings",
    "company_assets",
    "tax_invoices",
    "payroll_slips",
    "g50_declarations",
    "scf_journal_entries",
  ] as const) {
    const { error } = await db.from(table).delete().eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}
