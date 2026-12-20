import { BANNER_ART, BANNER_LOGO, BANNER_VIEWBOX } from "@shared/brand-art";
import { cn } from "@/lib/utils";

type PcbBannerProps = {
  className?: string;
  logo?: boolean;
  /** Fills its box and keeps the NFC zone at the right edge in view. */
  cover?: boolean;
};

/** The black PCB strip of the public card page, from the same constant drawing the Worker uses. */
export function PcbBanner({ className, logo = true, cover = false }: PcbBannerProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox={BANNER_VIEWBOX}
      preserveAspectRatio={cover ? "xMaxYMid slice" : undefined}
      className={cn("block w-full", className)}
      dangerouslySetInnerHTML={{ __html: logo ? BANNER_ART + BANNER_LOGO : BANNER_ART }}
    />
  );
}
