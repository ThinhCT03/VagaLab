import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { type Locale, localizedPath, translator } from "@/lib/i18n";
import { BrandMark } from "./brand-mark";
import { LanguageSwitch, ThemeToggle } from "./site-controls";

/** Minimal header for the owner portal. Kept separate from storefront navigation. */
export function PortalHeader({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const home = localizedPath("/", locale);
  return (
    <header className="border-b border-border-subtle">
      <Container className="flex h-[var(--nav-height)] items-center justify-between">
        <Link href={home} aria-label={t("VagaLab, về trang chủ", "VagaLab, home page")} className="-ml-1 inline-flex h-11 items-center px-1">
          <BrandMark />
        </Link>
        <div className="flex items-center">
          <Link href={home} className={buttonVariants({ variant: "ghost", size: "md" })}>
            <ArrowLeft aria-hidden="true" />
            <span className="max-sm:sr-only">{t("Về trang chủ", "Back to home")}</span>
          </Link>
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </Container>
    </header>
  );
}
