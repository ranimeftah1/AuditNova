import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AdvanceTax } from "@/lib/tax/calculations";
import { dbFail } from "@/lib/tax/db-error";
import { isIfu, type LegalForm, type TaxProfile, type TaxRegime } from "@/lib/tax/deadlines";

/** What the company card says about tax. A company without a card files like most: every month, with TVA. */
export type CompanyTax = {
  profile: TaxProfile;
  capital: number;
  /** One return for three months: simplified regime, and the wages of a flat-rate company. */
  quarterly: boolean;
  vat: boolean;
  /** The advance payment that goes with a monthly return, if any. */
  advance: AdvanceTax | null;
};

export const COMPANY_TAX_COLUMNS = "legal_form,tax_regime,employees_count,capital_dzd" as const;

export function companyTaxOf(
  co: {
    legal_form: string | null;
    tax_regime: string | null;
    employees_count: number | null;
    capital_dzd: number | null;
  } | null,
): CompanyTax {
  const profile: TaxProfile = {
    form: (co?.legal_form as LegalForm | null) ?? null,
    regime: (co?.tax_regime as TaxRegime | null) ?? null,
    workers: co?.employees_count ?? 0,
  };
  const flat = isIfu(profile.regime);
  return {
    profile,
    capital: Number(co?.capital_dzd ?? 0),
    quarterly: flat || profile.regime === "simplified",
    vat: !flat,
    advance: flat ? null : profile.form === "person" ? "irg" : "ibs",
  };
}

export async function readCompanyTax(
  db: SupabaseClient<Database>,
  owner: string,
): Promise<CompanyTax> {
  const { data, error } = await db
    .from("companies")
    .select(COMPANY_TAX_COLUMNS)
    .eq("user_id", owner)
    .maybeSingle();
  if (error) dbFail(error.message);
  return companyTaxOf(data);
}
