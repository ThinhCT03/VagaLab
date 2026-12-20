"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { DEFAULT_LOCALE, type Locale, type Translate, translator } from "@/lib/i18n";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/** Gives client components the page's language. Server components receive `locale` as a prop. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  // The export already carries the right <html lang> (scripts/localize-export.mjs); this covers
  // `next dev` and client-side navigation between the two languages.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT(): Translate {
  return translator(useLocale());
}
