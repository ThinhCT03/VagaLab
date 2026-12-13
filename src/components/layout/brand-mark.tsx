import { cn } from "@/lib/utils";

/**
 * VagaLab symbol from the Signature Series concept (slide 2): two notched wings forming a V above a
 * diamond. Geometry in a 100 × 80 box with a 0.6 slant, shared by the UI, the favicon and the
 * card artwork so the mark stays identical everywhere.
 */
export const LOGO_VIEWBOX = { w: 100, h: 80 } as const;

const LEFT_WING: readonly (readonly [number, number])[] = [
  [0, 0],
  [23, 0],
  [45.2, 37],
  [33.8, 56],
  [18.8, 31],
  [33, 31],
  [29.1, 24.5],
  [14.7, 24.5],
];

const toPath = (points: readonly (readonly [number, number])[]) =>
  `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;

export const LOGO_PATHS = [
  toPath(LEFT_WING),
  toPath(LEFT_WING.map(([x, y]) => [LOGO_VIEWBOX.w - x, y] as const)),
  toPath([
    [50, 44],
    [62, 62],
    [50, 80],
    [38, 62],
  ]),
] as const;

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
