import type { ReactNode } from "react";
import { LocaleProvider } from "@/components/i18n/locale-provider";
import type { Locale } from "@/lib/i18n";
import { Footer } from "./footer";
import { Navbar } from "./navbar";
import { PortalHeader } from "./portal-header";
import { SkipLink } from "./skip-link";

type ShellProps = Readonly<{ locale: Locale; children: ReactNode }>;

/** Public storefront chrome for /, /docs, /b2b and /privacy in one language. */
export function SiteShell({ locale, children }: ShellProps) {
  return (
    <LocaleProvider locale={locale}>
      <SkipLink locale={locale} />
      <Navbar locale={locale} />
      {children}
      <Footer locale={locale} />
    </LocaleProvider>
  );
}

/** Owner portal chrome. Separate from storefront navigation (docs/DESIGN_SYSTEM.md). */
export function PortalShell({ locale, children }: ShellProps) {
  return (
    <LocaleProvider locale={locale}>
      <SkipLink locale={locale} />
      <PortalHeader locale={locale} />
      {children}
    </LocaleProvider>
  );
}
