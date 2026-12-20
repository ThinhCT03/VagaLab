import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A plain CSS smartphone: graphite frame, thin bezel, island, status bar and home indicator.
 * No device image or brand. The screen is a fixed-ratio box, so changing content never shifts layout.
 */
export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("theme-dark relative mx-auto w-[300px]", className)}>
      {/* Side keys sit behind the frame edge. */}
      <span aria-hidden="true" className="absolute top-[18%] -left-[3px] h-[5%] w-[3px] rounded-l-[2px] bg-[#2b2e35]" />
      <span aria-hidden="true" className="absolute top-[25%] -left-[3px] h-[9%] w-[3px] rounded-l-[2px] bg-[#2b2e35]" />
      <span aria-hidden="true" className="absolute top-[36%] -left-[3px] h-[9%] w-[3px] rounded-l-[2px] bg-[#2b2e35]" />
      <span aria-hidden="true" className="absolute top-[28%] -right-[3px] h-[13%] w-[3px] rounded-r-[2px] bg-[#2b2e35]" />

      <div
        className={cn(
          "relative aspect-[9/19.5] rounded-[48px] p-[11px]",
          // Brushed graphite band, lit from the top left like the card.
          "bg-[linear-gradient(155deg,#3b3e45_0%,#1d1f24_18%,#131417_55%,#22252b_100%)]",
          "shadow-[0_48px_90px_-36px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.05)]",
        )}
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-[3px] rounded-[45px] border border-black/70" />
        <div className="phone-screen relative isolate h-full overflow-hidden rounded-[38px] bg-[#0c0d10] text-left">
          <StatusBar />
          <div className="absolute inset-x-0 top-[46px] bottom-0">{children}</div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[7px] left-1/2 z-30 h-[4px] w-[34%] -translate-x-1/2 rounded-full bg-white/70"
          />
        </div>
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div aria-hidden="true" className="absolute inset-x-0 top-0 z-30 flex h-[46px] items-center justify-between px-[26px] pt-1">
      <span className="text-[13px] font-semibold tracking-[0.01em] text-text-primary">9:41</span>
      <span className="absolute top-[11px] left-1/2 h-[26px] w-[31%] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-[5px] text-text-primary">
        <svg viewBox="0 0 17 11" className="h-[10px] w-[16px]" fill="currentColor">
          <rect x="0" y="7" width="3" height="4" rx="0.8" />
          <rect x="4.6" y="5" width="3" height="6" rx="0.8" />
          <rect x="9.2" y="2.6" width="3" height="8.4" rx="0.8" />
          <rect x="13.8" y="0" width="3" height="11" rx="0.8" />
        </svg>
        <svg viewBox="0 0 15 11" className="h-[10px] w-[14px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <path d="M1.2 4.2a9 9 0 0 1 12.6 0M3.6 6.6a5.6 5.6 0 0 1 7.8 0" />
          <circle cx="7.5" cy="9.3" r="0.9" fill="currentColor" stroke="none" />
        </svg>
        <svg viewBox="0 0 26 12" className="h-[11px] w-[24px]">
          <rect x="0.6" y="0.6" width="22" height="10.8" rx="3" fill="none" stroke="currentColor" strokeOpacity="0.45" />
          <rect x="2.4" y="2.4" width="16" height="7.2" rx="1.6" fill="currentColor" />
          <path d="M24.2 4v4" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </span>
    </div>
  );
}

/** Mobile browser address bar used by every page-like screen. Shows host prominently, path muted. */
export function BrowserBar({ host, path, progress }: { host: string; path: string; progress?: boolean }) {
  return (
    <div className="relative px-3 pt-1 pb-2.5">
      <div className="flex h-[34px] items-center justify-center gap-1.5 rounded-[11px] bg-[#1b1d22] px-3 text-[12px]">
        <Lock aria-hidden="true" className="size-[11px] shrink-0 text-text-secondary" />
        <span className="truncate">
          <span className="text-text-primary">{host}</span>
          <span className="text-text-secondary">{path}</span>
        </span>
      </div>
      {progress ? (
        <span aria-hidden="true" className="absolute inset-x-3 bottom-[5px] h-[2px] overflow-hidden rounded-full bg-white/5">
          <span className="phone-progress block h-full w-full origin-left bg-accent-gold" />
        </span>
      ) : null}
    </div>
  );
}

/** Transient confirmation pill inside the phone. Purely visual; the controls announce the same text. */
export function PhoneToast({ text, tone = "neutral" }: { text: string | null; tone?: "neutral" | "danger" }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[26px] z-20 flex justify-center px-4">
      <span
        data-visible={text !== null}
        className={cn(
          "phone-toast rounded-full border px-3.5 py-2 text-[12px] font-medium shadow-[0_12px_30px_-10px_rgba(0,0,0,0.8)]",
          tone === "danger" ? "border-led-red/40 bg-[#24161a] text-text-primary" : "border-border-subtle bg-bg-surface-hover text-text-primary",
        )}
      >
        {text}
      </span>
    </div>
  );
}
