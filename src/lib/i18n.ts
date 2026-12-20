/**
 * Languages of the site. Vietnamese is the default and keeps the original URLs; English lives under
 * /en with the same paths and the same anchor ids. Copy is written next to where it is used as
 * t("Vietnamese", "English"); long texts have an English file in src/content/en.
 */
export type Locale = "vi" | "en";

export const DEFAULT_LOCALE: Locale = "vi";

export type Translate = <T>(vi: T, en: T) => T;

const TRANSLATE: Record<Locale, Translate> = { vi: (vi) => vi, en: (_vi, en) => en };

/** The picker for one language. Stable per locale, so it is safe in hook dependencies. */
export function translator(locale: Locale): Translate {
  return TRANSLATE[locale];
}

const EN_PATH = /^\/en(?=$|[/#?])/;

export function localeOfPath(path: string): Locale {
  return EN_PATH.test(path) ? "en" : "vi";
}

/** "/docs" → "/en/docs", "/#faq" → "/en#faq", and back. Accepts a path of either language. */
export function localizedPath(path: string, locale: Locale): string {
  const bare = path.replace(EN_PATH, "");
  const vietnamese = bare.startsWith("/") ? bare : `/${bare}`;
  if (locale === "vi") return vietnamese;
  return vietnamese === "/" || /^\/[#?]/.test(vietnamese) ? `/en${vietnamese.slice(1)}` : `/en${vietnamese}`;
}
