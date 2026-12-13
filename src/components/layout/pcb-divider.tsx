import { cn } from "@/lib/utils";

type PcbDividerProps = {
  /** Where the gold jog sits along the line. */
  align?: "left" | "center" | "right";
  className?: string;
};

const GROW: Record<NonNullable<PcbDividerProps["align"]>, [string, string]> = {
  left: ["grow-[1]", "grow-[9]"],
  center: ["grow-[1]", "grow-[1]"],
  right: ["grow-[9]", "grow-[1]"],
};

/**
 * Hairline section divider drawn like a routed trace: it steps up through a 45° gold jog
 * and ends in a via pad. Purely decorative.
 */
export function PcbDivider({ align = "left", className }: PcbDividerProps) {
  const [before, after] = GROW[align];
  return (
    <div aria-hidden="true" className={cn("flex h-4 w-full items-stretch", className)}>
      <span className={cn("basis-0 self-end border-b border-border-subtle", before)} />
      <svg viewBox="0 0 112 16" className="h-4 w-28 shrink-0 overflow-visible" fill="none">
        <path d="M0 15.5h44l8-8h40" stroke="var(--accent-gold)" strokeWidth="1" />
        <circle cx="98" cy="7.5" r="3.5" fill="var(--bg-primary)" stroke="var(--accent-gold)" strokeWidth="1.5" />
        <path d="M101.5 7.5H112" stroke="var(--border-subtle)" strokeWidth="1" />
      </svg>
      <span className={cn("mt-[7px] basis-0 self-start border-b border-border-subtle", after)} />
    </div>
  );
}
