import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { type Locale, translator } from "@/lib/i18n";
import { navigation } from "@/lib/navigation";
import { resolveInquiry } from "@/lib/inquiry";
import { publicConfig } from "@/lib/public-config";
import { cn } from "@/lib/utils";

/**
 * Storefront-only bottom bar below 768 px (docs/DESIGN_SYSTEM.md). Shows a verified contact
 * channel when configured, otherwise status text. Body padding is reserved in globals via :has().
 * The label asks about the launch date; it never suggests an automatic notification signup.
 */
export function MobileStickyBar({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const { portal } = navigation(locale);
  const primary = resolveInquiry(publicConfig, locale).channels[0];

  return (
    <div
      data-sticky-bar
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex h-[var(--sticky-bar-height)] items-center justify-between gap-3 px-5">
        {primary ? (
          <a
            href={primary.url}
            rel="noopener noreferrer"
            target="_blank"
            className={cn(buttonVariants({ variant: "primary", size: "md" }), "flex-1")}
          >
            {t("Hỏi ngày mở bán", "Ask about launch")} · {primary.label}
          </a>
        ) : (
          <p className="min-w-0 leading-tight">
            <span className="mono-label block text-[10px] text-text-secondary">{t("Trạng thái", "Status")}</span>
            <span className="block truncate text-[14px] font-medium text-text-primary">{t("Mẫu thử · chưa mở bán", "Prototype · not on sale")}</span>
          </p>
        )}
        <Link href={portal.href} className={buttonVariants({ variant: "secondary", size: "md" })}>
          {portal.label}
        </Link>
      </div>
    </div>
  );
}
