import type { ReactNode } from "react";
import type { UseCase } from "@/content/b2b";
import type { B2bUseCaseId } from "@/lib/b2b-inquiry";
import { cn } from "@/lib/utils";

/** Hairline pictograms, one per scenario, in the card's gold-on-black language. */
const GLYPHS: Record<B2bUseCaseId, ReactNode> = {
  staff: (
    <>
      <rect x="6" y="11" width="36" height="24" rx="3" />
      <circle cx="16" cy="21" r="4" />
      <path d="M11 30c1.5-3 8.5-3 10 0M26 19h10M26 24h7" />
    </>
  ),
  gifts: (
    <>
      <rect x="8" y="18" width="32" height="20" rx="2" />
      <path d="M6 13h36v5H6zM24 13v25M24 13c-3-6-10-6-9-1M24 13c3-6 10-6 9-1" />
    </>
  ),
  events: (
    <>
      <path d="M8 36h32M14 36V24h20v12M24 24V14" />
      <rect x="20" y="6" width="8" height="10" rx="4" />
      <path d="M17 14a7 7 0 0 0 14 0" />
    </>
  ),
  hackathon: (
    <>
      <path d="M17 14l-9 10 9 10M31 14l9 10-9 10M27 10l-6 28" />
    </>
  ),
  partners: (
    <>
      <rect x="6" y="16" width="22" height="16" rx="2" />
      <rect x="20" y="10" width="22" height="16" rx="2" />
      <path d="M26 18h10M26 22h6" />
    </>
  ),
};

/**
 * Use cases strung along one routed trace: each scenario is a pad on the line. On wide screens the
 * rows alternate sides of a centred trace; on phones the trace runs down the left edge.
 */
export function UseCaseTrace({ items }: { items: readonly UseCase[] }) {
  return (
    <ol className="relative mt-12 md:mt-16">
      <span aria-hidden="true" className="absolute top-2 bottom-2 left-[11px] w-px bg-accent-gold/40 lg:left-1/2" />
      {items.map((item, i) => {
        const right = i % 2 === 1;
        return (
          <li key={item.id} data-use-case={item.id} className="relative grid pb-12 pl-12 last:pb-0 lg:grid-cols-2 lg:gap-24 lg:pl-0 lg:[&:nth-child(n+3)]:-mt-16">
            <span
              aria-hidden="true"
              className="absolute top-1.5 left-[5px] size-[13px] rounded-full border-[1.5px] border-accent-gold bg-bg-primary lg:left-[calc(50%-6px)]"
            />
            <div className={cn("lg:max-w-md", right ? "lg:col-start-2" : "lg:justify-self-end lg:text-right")}>
              <div className={cn("flex items-center gap-4", !right && "lg:flex-row-reverse")}>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 48 48"
                  className="size-12 shrink-0 text-accent-gold"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  {GLYPHS[item.id]}
                </svg>
                <div>
                  <p className="mono-label text-text-secondary">{item.index}</p>
                  <h3 className="mt-1 text-[20px] leading-[1.3] font-bold text-text-primary md:text-[22px]">{item.title}</h3>
                </div>
              </div>
              <p className="mt-4 text-[16px] leading-[1.6] text-text-primary/90">{item.scenario}</p>
              <p className="mt-2 text-[15px] leading-[1.6] text-text-secondary">{item.detail}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
