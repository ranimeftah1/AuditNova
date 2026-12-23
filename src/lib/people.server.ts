import { supabaseAdmin } from "@/integrations/supabase/client.server";

/** What other members may see of an account: never the email or the phone. */
export type Person = {
  id: string;
  name: string;
  accountType: string;
  accountSubtype: string | null;
  /** One of the fictional accounts used for presentations (reserved example.com address). */
  demo: boolean;
};

/** Public names of accounts: the company name when there is one, else the person's name. */
export async function peopleByIds(
  ids: (string | null | undefined)[],
): Promise<Map<string, Person>> {
  const out = new Map<string, Person>();
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!unique.length) return out;
  const [{ data: profiles, error }, { data: companies }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id,first_name,last_name,email,account_type,account_subtype")
      .in("id", unique),
    supabaseAdmin.from("companies").select("user_id,legal_name,trade_name").in("user_id", unique),
  ]);
  if (error) throw new Error(error.message);
  const company = new Map(
    (companies ?? []).map((c) => [c.user_id, c.trade_name || c.legal_name || ""]),
  );
  for (const p of profiles ?? []) {
    const person = `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim();
    out.set(p.id, {
      id: p.id,
      name: (p.account_type === "enterprise" && company.get(p.id)) || person || "—",
      accountType: p.account_type ?? "enterprise",
      accountSubtype: p.account_subtype,
      demo: (p.email ?? "").toLowerCase().endsWith("@example.com"),
    });
  }
  return out;
}
