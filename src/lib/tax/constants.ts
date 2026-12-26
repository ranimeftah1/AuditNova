import { trDeep } from "@/lib/tr";
export const TVA_RATES = {
  standard: 0.19,
  reduced: 0.09,
  exempt: 0,
} as const;

export type TvaRateKey = keyof typeof TVA_RATES;

export const CNAS_EMPLOYER_RATE = 0.26;
export const CNAS_EMPLOYEE_RATE = 0.09;

/**
 * TAP (taxe sur l'activité professionnelle) was abolished for all taxpayers by
 * Loi de finances 2024, art. 14 (from 1 January 2024). Only the "taxe locale de
 * solidarité" (LF 2024, art. 15 — CID art. 231 bis and following) remains, and
 * only for mining activities and pipeline transport of hydrocarbons.
 */
export const TLS_RATES = {
  none: 0,
  mining: 0.015,
  pipeline: 0.03,
} as const;

export type TlsActivity = keyof typeof TLS_RATES;

/** IBS rates (CIDTA art. 150): 19% production of goods; 23% building, public works,
 * hydraulics, tourism and thermal activities (excluding travel agencies); 26% all other. */
export const IBS_RATES = {
  standard: 0.26,
  production: 0.19,
  construction: 0.23,
} as const;

export type IbsRegime = keyof typeof IBS_RATES;

/**
 * IRG on salaries (CIDTA art. 104, barème in force since January 2022, unchanged by
 * LF 2026). Annual brackets 240 000 / 480 000 / 960 000 / 1 920 000 / 3 840 000 DA,
 * applied monthly (divided by 12) to the taxable income (gross − CNAS employee share).
 */
export const IRG_MONTHLY_BRACKETS = [
  { min: 0, max: 20_000, rate: 0 },
  { min: 20_000, max: 40_000, rate: 0.23 },
  { min: 40_000, max: 80_000, rate: 0.27 },
  { min: 80_000, max: 160_000, rate: 0.3 },
  { min: 160_000, max: 320_000, rate: 0.33 },
  { min: 320_000, max: Infinity, rate: 0.35 },
] as const;

/** First abatement: 40% of the IRG itself, between 1 000 and 1 500 DA per month. */
export const IRG_ABATTEMENT_RATE = 0.4;
export const IRG_ABATTEMENT_MONTHLY_MIN = 1000;
export const IRG_ABATTEMENT_MONTHLY_CAP = 1500;

/** Taxable monthly income up to this amount is fully exempt. */
export const IRG_EXEMPTION_THRESHOLD = 30_000;
/** Second abatement for taxable income above the exemption and up to this amount:
 * IRG = IRG after the first abatement × 137/51 − 27 925/8. */
export const IRG_SECOND_ABATTEMENT_CEILING = 35_000;

export const G50_DEADLINE_DAY = 20;

export const SCF_ACCOUNT_CLASSES = trDeep([
  { class: 1, labelAr: "حسابات رأس المال", labelFr: "Comptes de capitaux" },
  { class: 2, labelAr: "حسابات التثبيتات", labelFr: "Comptes d'immobilisations" },
  {
    class: 3,
    labelAr: "حسابات المخزونات والحسابات الجارية",
    labelFr: "Comptes de stocks et en-cours",
  },
  { class: 4, labelAr: "حسابات الغير", labelFr: "Comptes de tiers" },
  { class: 5, labelAr: "الحسابات المالية", labelFr: "Comptes financiers" },
  { class: 6, labelAr: "حسابات الأعباء", labelFr: "Comptes de charges" },
  { class: 7, labelAr: "حسابات المنتجات", labelFr: "Comptes de produits" },
] as const);

/** Default chart of accounts (Algerian SCF) — the accounts the platform writes to. */
export const SCF_DEFAULT_ACCOUNTS = [
  { code: "101", label: "Capital émis", class: 1 },
  { code: "30", label: "Stocks de marchandises", class: 3 },
  { code: "31", label: "Matières premières et fournitures", class: 3 },
  { code: "380", label: "Achats de marchandises", class: 3 },
  { code: "381", label: "Achats de matières premières", class: 3 },
  { code: "401", label: "Fournisseurs de stocks et services", class: 4 },
  { code: "411", label: "Clients", class: 4 },
  { code: "421", label: "Personnel, rémunérations dues", class: 4 },
  { code: "431", label: "Organismes sociaux (CNAS)", class: 4 },
  { code: "442", label: "État, impôts et taxes recouvrables sur des tiers (IRG)", class: 4 },
  { code: "4456", label: "TVA récupérable", class: 4 },
  { code: "4457", label: "TVA collectée", class: 4 },
  { code: "44551", label: "TVA à décaisser", class: 4 },
  { code: "44567", label: "Crédit de TVA à reporter", class: 4 },
  { code: "447", label: "Autres impôts, taxes et versements assimilés", class: 4 },
  { code: "512", label: "Banque", class: 5 },
  { code: "53", label: "Caisse", class: 5 },
  { code: "600", label: "Achats de marchandises vendues", class: 6 },
  { code: "601", label: "Matières premières consommées", class: 6 },
  { code: "604", label: "Achats d'études et de prestations de services", class: 6 },
  { code: "631", label: "Rémunérations du personnel", class: 6 },
  { code: "635", label: "Cotisations aux organismes sociaux", class: 6 },
  { code: "645", label: "Autres impôts et taxes (hors impôts sur les résultats)", class: 6 },
  { code: "700", label: "Ventes de marchandises", class: 7 },
  { code: "701", label: "Ventes de produits finis", class: 7 },
  { code: "706", label: "Prestations de services", class: 7 },
] as const;

/** What an invoice is about; decides its revenue or purchase account. */
export const INVOICE_NATURES = ["goods", "products", "services"] as const;
export type InvoiceNature = (typeof INVOICE_NATURES)[number];

/** SCF account of an invoice, by direction and nature. */
export const INVOICE_ACCOUNTS: Record<"sale" | "purchase", Record<InvoiceNature, string>> = {
  sale: { goods: "700", products: "701", services: "706" },
  purchase: { goods: "380", products: "381", services: "604" },
};
