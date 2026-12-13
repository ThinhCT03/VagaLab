import { cn } from "@/lib/utils";

type BrandSymbolProps = { className?: string; title?: string };

/**
 * Original VagaLab symbol: a chamfered board outline (same chamfer as the VL-K1 keychain)
 * holding a "V" of two 45° traces that meet in a plated via.
 */
export function BrandSymbol({ className, title }: BrandSymbolProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("size-7", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
    >
      <path
        d="M5 2.75h18.5l5.75 5.75V26.5a2.75 2.75 0 0 1-2.75 2.75H5A2.75 2.75 0 0 1 2.25 26.5V5.5A2.75 2.75 0 0 1 5 2.75Z"
        stroke="var(--text-primary)"
        strokeOpacity="0.85"
        strokeWidth="1.5"
      />
      <g stroke="var(--accent-gold)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8.5 8.5v3.5l6.1 6.1" />
        <path d="M23.5 8.5v3.5l-6.1 6.1" />
      </g>
      <circle cx="8.5" cy="8.5" r="1.7" fill="var(--accent-gold)" />
      <circle cx="23.5" cy="8.5" r="1.7" fill="var(--accent-gold)" />
      <circle cx="16" cy="20.5" r="3.1" fill="var(--accent-gold)" />
      <circle cx="16" cy="20.5" r="1.15" fill="var(--bg-primary)" />
    </svg>
  );
}

/** Symbol plus wordmark. Decorative inside a labelled link. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandSymbol />
      <span className="text-[19px] leading-none font-bold tracking-[-0.02em] text-text-primary">VagaLab</span>
    </span>
  );
}
