import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { type Locale, localizedPath, translator } from "@/lib/i18n";
import { navigation } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";
import { LanguageSwitch, ThemeToggle } from "./site-controls";

/** Storefront navigation. Solid surface with a single hairline; no blur or floating chrome. */
export function Navbar({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const { primary, portal } = navigation(locale);
  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg-primary">
      <Container className="flex h-[var(--nav-height)] items-center justify-between gap-6">
        <Link href={localizedPath("/", locale)} aria-label={t("VagaLab, về trang chủ", "VagaLab, home page")} className="-ml-1 inline-flex h-11 items-center rounded-md px-1">
          <BrandMark />
        </Link>

        <nav aria-label={t("Điều hướng chính", "Main navigation")} className="hidden lg:block">
          <NavLinks items={primary} />
        </nav>

        <div className="flex items-center">
          <LanguageSwitch />
          <ThemeToggle />
          <Link href={portal.href} className={cn(buttonVariants({ variant: "secondary", size: "md" }), "ml-3 hidden lg:inline-flex")}>
            {portal.label}
          </Link>
          <div className="lg:hidden">
            <MobileNav items={primary} portal={portal} />
          </div>
        </div>
      </Container>
    </header>
  );
}
