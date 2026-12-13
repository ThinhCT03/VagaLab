import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PORTAL_NAV } from "@/lib/navigation";
import { resolveInquiry } from "@/lib/inquiry";
import { publicConfig } from "@/lib/public-config";
import { cn } from "@/lib/utils";

/**
 * Storefront-only bottom bar below 768 px (docs/DESIGN_SYSTEM.md). Shows a verified contact
 * channel when configured, otherwise status text. Body padding is reserved in globals via :has().
 * The label asks about the launch date; it never suggests an automatic notification signup.
 */
export function MobileStickyBar() {
  const primary = resolveInquiry(publicConfig).channels[0];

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
            Hỏi ngày mở bán · {primary.label}
          </a>
        ) : (
          <p className="min-w-0 leading-tight">
            <span className="mono-label block text-[10px] text-text-secondary">Trạng thái</span>
            <span className="block truncate text-[14px] font-medium text-text-primary">Mẫu thử · chưa mở bán</span>
          </p>
        )}
        <Link href={PORTAL_NAV.href} className={buttonVariants({ variant: "secondary", size: "md" })}>
          {PORTAL_NAV.label}
        </Link>
      </div>
    </div>
  );
}
