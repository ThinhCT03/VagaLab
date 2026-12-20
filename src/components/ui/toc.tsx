import { type Locale, translator } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type TocItem = { id: string; index: string; label: string };

/**
 * In-page table of contents. Plain anchors, so it works without JavaScript; the global
 * scroll-padding keeps headings clear of the sticky navbar. Use one `rail` (lg and up) and one
 * `disclosure` (below lg) per page; only one is ever displayed.
 */
type TocProps = { items: readonly TocItem[]; variant: "rail" | "disclosure"; locale: Locale; className?: string };

export function Toc({ items, variant, locale, className }: TocProps) {
  const t = translator(locale);
  const title = t("Mục lục", "Contents");
  const list = (
    <ol className="mt-3">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            className="group flex min-h-11 items-center gap-3 rounded-sm text-[15px] text-text-secondary outline-accent-gold transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span className="mono-label w-6 shrink-0 text-text-secondary transition-colors group-hover:text-accent-gold">
              {item.index}
            </span>
            <span>{item.label}</span>
          </a>
        </li>
      ))}
    </ol>
  );

  if (variant === "rail") {
    return (
      <nav aria-label={title} data-toc="rail" className={cn("sticky top-[calc(var(--nav-height)+32px)] hidden lg:block", className)}>
        <p className="mono-label text-text-secondary">{title}</p>
        {list}
      </nav>
    );
  }

  return (
    <nav aria-label={title} data-toc="disclosure" className={cn("lg:hidden", className)}>
      <details className="group border-y border-border-subtle">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-sm text-[15px] font-semibold text-text-primary outline-accent-gold focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
          <span>
            {title}{" "}
            <span className="mono-label ml-2 font-normal text-text-secondary">
              {items.length} {t("mục", "sections")}
            </span>
          </span>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 text-accent-gold transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M3 6l5 5 5-5" />
          </svg>
        </summary>
        <div className="pb-3">{list}</div>
      </details>
    </nav>
  );
}
