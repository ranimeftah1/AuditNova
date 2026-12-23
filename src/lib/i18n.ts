import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import ar from "@/locales/ar.json";

export const SUPPORTED_LOCALES = ["ar", "fr", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

const STORAGE_KEY = "auditnova_locale";

/**
 * French and English texts of interface strings written in Arabic in the code
 * (see tr.ts). Arabic is the default and needs none of this, so it is only
 * downloaded when French or English is used.
 */
export type UiDictionary = Record<string, { fr?: string; en?: string }>;
export let uiDictionary: UiDictionary = {};

if (!i18n.isInitialized) {
  // Every page starts in Arabic, as the server renders it. The visitor's own
  // language is applied right after by `languageReady()`, which avoids a
  // mismatch between the server's page and the browser's first render.
  i18n.use(initReactI18next).init({
    lng: "ar",
    resources: { ar: { translation: ar } },
    fallbackLng: "ar",
    supportedLngs: SUPPORTED_LOCALES as unknown as string[],
    interpolation: { escapeValue: false },
  });
}

const isLocale = (v: string | null | undefined): v is Locale =>
  SUPPORTED_LOCALES.includes(v as Locale);

/** Saved choice first, then the browser's languages, then Arabic. */
function preferredLocale(): Locale {
  if (typeof window === "undefined") return "ar";
  try {
    const saved = localStorage.getItem(STORAGE_KEY)?.slice(0, 2);
    if (isLocale(saved)) return saved;
  } catch {
    // Storage can be blocked: fall through to the browser's languages.
  }
  for (const l of navigator.languages ?? [navigator.language]) {
    const short = l?.slice(0, 2).toLowerCase();
    if (isLocale(short)) return short;
  }
  return "ar";
}

async function loadLocale(lang: Locale) {
  if (lang === "ar") return;
  const [strings, ui] = await Promise.all([
    i18n.hasResourceBundle(lang, "translation")
      ? null
      : lang === "fr"
        ? import("@/locales/fr.json")
        : import("@/locales/en.json"),
    Object.keys(uiDictionary).length ? null : import("@/locales/ui.json"),
  ]);
  if (ui) uiDictionary = ui.default as UiDictionary;
  if (strings) i18n.addResourceBundle(lang, "translation", strings.default);
}

/** Switches language: downloads its texts if needed, applies it and remembers it. */
export async function setLanguage(lang: Locale) {
  await loadLocale(lang);
  await i18n.changeLanguage(lang);
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // The choice then lasts for this visit only.
  }
}

// Start downloading early, so a French or English visitor waits as little as possible.
const initialLocale = preferredLocale();
const initialLoad = initialLocale === "ar" ? null : loadLocale(initialLocale).catch(() => {});

let ready: Promise<void> | null = null;
/** Applies the visitor's language once; later calls return the same promise. */
export function languageReady(): Promise<void> {
  ready ??= (async () => {
    if (!initialLoad) return;
    await initialLoad;
    // The texts did not arrive (connection lost): the page stays in Arabic.
    if (!i18n.hasResourceBundle(initialLocale, "translation")) return;
    await i18n.changeLanguage(initialLocale);
  })();
  return ready;
}

export function applyDirection(lang: string) {
  if (typeof document === "undefined") return;
  const dir = lang === "ar" ? "rtl" : "ltr";
  document.documentElement.setAttribute("dir", dir);
  document.documentElement.setAttribute("lang", lang);
}

i18n.on("languageChanged", applyDirection);

export default i18n;
