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
  { class: 2, labelAr: "حسابات الالتزامات", labelFr: "Comptes de passif" },
  { class: 3, labelAr: "حسابات الأصول", labelFr: "Comptes d'actif" },
  { class: 4, labelAr: "حسابات الطرف الثالث", labelFr: "Comptes de tiers" },
  { class: 5, labelAr: "حسابات المالية", labelFr: "Comptes financiers" },
  { class: 6, labelAr: "حسابات المصاريف", labelFr: "Comptes de charges" },
  { class: 7, labelAr: "حسابات الإيرادات", labelFr: "Comptes de produits" },
] as const);

export const SCF_DEFAULT_ACCOUNTS = [
  { code: "101", label: "Capital social", class: 1 },
  { code: "401", label: "Fournisseurs", class: 4 },
  { code: "411", label: "Clients", class: 4 },
  { code: "421", label: "Personnel - Rémunérations dues", class: 4 },
  { code: "431", label: "Sécurité sociale (CNAS)", class: 4 },
  { code: "445", label: "État - TVA à payer", class: 4 },
  { code: "512", label: "Banque", class: 5 },
  { code: "531", label: "Caisse", class: 5 },
  { code: "601", label: "Achats de marchandises", class: 6 },
  { code: "607", label: "Achats de marchandises (TVA)", class: 6 },
  { code: "641", label: "Rémunérations du personnel", class: 6 },
  { code: "645", label: "Charges de sécurité sociale", class: 6 },
  { code: "701", label: "Ventes de marchandises", class: 7 },
  { code: "707", label: "Ventes de marchandises (TVA)", class: 7 },
] as const;
