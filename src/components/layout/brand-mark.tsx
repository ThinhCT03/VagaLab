import { LOGO_PATHS, LOGO_VIEWBOX } from "@shared/brand-art";
import { cn } from "@/lib/utils";

export { LOGO_PATHS, LOGO_VIEWBOX };

type BrandSymbolProps = { className?: string; title?: string };

export function BrandSymbol({ className, title }: BrandSymbolProps) {
  return (
    <svg
      viewBox={`0 0 ${LOGO_VIEWBOX.w} ${LOGO_VIEWBOX.h}`}
      className={cn("h-6 w-[30px]", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {LOGO_PATHS.map((d) => (
        <path key={d} d={d} fill="var(--accent-gold)" />
      ))}
    </svg>
  );
}

/** Symbol plus wordmark. Decorative inside a labelled link. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandSymbol />
      <span className="text-[19px] leading-none font-bold tracking-[-0.01em] text-text-primary">VagaLab</span>
    </span>
  );
}
