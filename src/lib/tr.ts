import i18n from "@/lib/i18n";
import ui from "@/locales/ui.json";

/**
 * Interface text written in Arabic in the code, translated at render time.
 *
 * `tr("المستندات")` returns the Arabic text in Arabic, and its French or
 * English version from src/locales/ui.json in those languages. A text with
 * no translation yet stays in Arabic rather than showing a key. Values go in
 * `{{name}}` placeholders: `tr("{{n}} مستخدم", { n: 3 })`.
 *
 * The page tree is re-rendered when the language changes (see __root.tsx),
 * so a `tr()` call anywhere in a render picks up the new language. Module-level
 * constants keep the Arabic source and are passed through `tr()` where shown.
 */
type Entry = { fr?: string; en?: string };
const dict = ui as Record<string, Entry>;

export function currentLang(): "ar" | "fr" | "en" {
  const l = (i18n.resolvedLanguage ?? i18n.language ?? "ar").slice(0, 2);
  return l === "fr" || l === "en" ? l : "ar";
}

export function tr(
  text: string,
  vars?: Record<string, string | number | null | undefined>,
): string {
  const lang = currentLang();
  let out = lang === "ar" ? text : (dict[text]?.[lang] ?? text);
  if (vars) out = out.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(vars[k] ?? ""));
  return out;
}

/** Locale for numbers and dates in the current language. */
export function dateLocale(): string {
  const lang = currentLang();
  return lang === "ar" ? "ar-DZ" : lang === "fr" ? "fr-DZ" : "en-GB";
}

const AR = /[؀-ۿ]/;

/**
 * For label tables defined once at module level: returns a view of `value`
 * whose Arabic strings are passed through tr() each time they are read, so
 * they follow the current language. Other values are returned as they are.
 */
export function trDeep<T>(value: T): T {
  if (typeof value === "string") return (AR.test(value) ? tr(value) : value) as T;
  if (value === null || typeof value !== "object") return value;
  return new Proxy(value as object, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      if (typeof v === "string") return AR.test(v) ? tr(v) : v;
      if (v !== null && typeof v === "object") return trDeep(v);
      return v;
    },
  }) as T;
}
