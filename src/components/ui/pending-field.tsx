import { type Locale, translator } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Visible marker for information that must be confirmed before launch (operator details,
 * channels). Never replace it with a plausible-looking placeholder value.
 */
export function PendingField({ label, locale, className }: { label: string; locale: Locale; className?: string }) {
  return (
    <span
      data-pending-field
      className={cn(
        "inline-flex flex-wrap items-baseline gap-x-2 border border-dashed border-accent-gold/60 bg-accent-gold-muted px-2 py-0.5 text-[15px] text-text-primary",
        className,
      )}
    >
      <span className="mono-label text-accent-gold">{translator(locale)("Chờ xác nhận", "To be confirmed")}</span>
      <span>{label}</span>
    </span>
  );
}
