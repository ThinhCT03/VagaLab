import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Container } from "./container";

type SectionProps = {
  id: string;
  /** Engineering-drawing index, e.g. "01". */
  index: string;
  /** Short uppercase label next to the index, e.g. "Phần cứng". */
  label: string;
  title: ReactNode;
  children?: ReactNode;
  className?: string;
};

/** Anchored landing section with a mono index header and an H2 tied to the region label. */
export function Section({ id, index, label, title, children, className }: SectionProps) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className={cn("py-16 md:py-20", className)}>
      <Container>
        <p className="mono-label flex items-center gap-3 text-text-secondary">
          <span className="text-accent-gold">{index}</span>
          <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
          <span>{label}</span>
        </p>
        <h2
          id={headingId}
          className="mt-5 max-w-[26ch] text-[28px] leading-[1.2] font-bold tracking-[-0.008em] text-balance text-text-primary md:text-4xl"
        >
          {title}
        </h2>
        {children}
      </Container>
    </section>
  );
}
