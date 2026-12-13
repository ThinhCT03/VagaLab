import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

type PageHeroProps = {
  /** Mono route label, e.g. "/docs". */
  route: string;
  /** Short uppercase label after the route, e.g. "Hướng dẫn". */
  label: string;
  title: ReactNode;
  lead?: ReactNode;
  /** Right-hand column from lg (a spec plate, a status note). Stacks below the lead on smaller screens. */
  aside?: ReactNode;
  className?: string;
};

/** Opening header for supporting pages: route label, H1, lead and an optional aside. */
export function PageHero({ route, label, title, lead, aside, className }: PageHeroProps) {
  return (
    <header className={cn("border-b border-border-subtle pt-14 pb-12 md:pt-20 md:pb-16", className)}>
      <Container className={cn(aside && "lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end lg:gap-16")}>
        <div>
          <p className="mono-label flex items-center gap-3 text-text-secondary" data-testid="route-label">
            <span className="text-accent-gold">{route}</span>
            <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
            <span>{label}</span>
          </p>
          <h1 className="mt-5 max-w-[22ch] text-[clamp(28px,8.4vw,34px)] leading-[1.14] font-bold tracking-[-0.012em] text-balance text-text-primary sm:text-[44px] lg:text-[48px] xl:text-[52px]">
            {title}
          </h1>
          {lead ? <div className="mt-6 max-w-[58ch] text-[17px] leading-[1.65] md:text-[18px]">{lead}</div> : null}
        </div>
        {aside ? <div className="mt-10 lg:mt-0">{aside}</div> : null}
      </Container>
    </header>
  );
}
