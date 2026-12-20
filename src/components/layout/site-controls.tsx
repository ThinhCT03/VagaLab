"use client";

import { Moon, Sun } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { buttonVariants } from "@/components/ui/button";
import { localizedPath } from "@/lib/i18n";
import { THEME_COLOR, THEME_KEY, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const control = cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-text-primary [&_svg]:size-[18px]");

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  // Another tab changed the choice.
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null) applyTheme(event.newValue === "light" ? "light" : "dark");
  };
  window.addEventListener("storage", onStorage);
  return () => {
    observer.disconnect();
    window.removeEventListener("storage", onStorage);
  };
}
const readTheme = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const serverTheme = (): Theme => "dark";

function applyTheme(theme: Theme): void {
  if (theme === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
}

/** Switches light and dark. The choice is the only thing the site keeps in the browser. */
export function ThemeToggle() {
  const t = useT();
  const theme = useSyncExternalStore(subscribe, readTheme, serverTheme);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  }, [theme]);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    applyTheme(next);
    try {
      if (next === "light") localStorage.setItem(THEME_KEY, next);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // Storage is blocked: the choice still applies to this page view.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      data-testid="theme-toggle"
      aria-label={theme === "light" ? t("Chuyển sang giao diện tối", "Switch to dark mode") : t("Chuyển sang giao diện sáng", "Switch to light mode")}
      className={control}
    >
      {theme === "light" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </button>
  );
}

/** A plain link to the same page in the other language; keeps the query and the anchor. */
export function LanguageSwitch() {
  const other = useLocale() === "vi" ? "en" : "vi";
  const href = localizedPath(usePathname(), other);
  return (
    // A full page load, so the new document has the right <html lang> from the start.
    <a
      href={href}
      hrefLang={other}
      lang={other}
      data-testid="language-switch"
      aria-label={other === "en" ? "EN · Switch to English" : "VI · Chuyển sang tiếng Việt"}
      onClick={(event) => {
        event.currentTarget.href = `${href}${window.location.search}${window.location.hash}`;
      }}
      className={cn(control, "font-mono text-[13px] tracking-[0.06em]")}
    >
      {other.toUpperCase()}
    </a>
  );
}
