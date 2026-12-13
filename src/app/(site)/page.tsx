import { PcbDivider } from "@/components/layout/pcb-divider";
import { MobileStickyBar } from "@/components/layout/mobile-sticky-bar";
import { FinalCta } from "@/components/landing/contact/final-cta";
import { FaqSection } from "@/components/landing/faq/faq-section";
import { Hero } from "@/components/landing/hero";
import { PlaygroundSection } from "@/components/landing/playground/playground-section";
import { HardwareStub, PricingStub } from "@/components/landing/section-stubs";
import { Container } from "@/components/ui/container";

export default function HomePage() {
  return (
    <>
      <main id="main">
        <Hero />
        <Container>
          <PcbDivider align="left" />
        </Container>
        <HardwareStub />
        <Container>
          <PcbDivider align="center" />
        </Container>
        <PlaygroundSection />
        <Container>
          <PcbDivider align="right" />
        </Container>
        <PricingStub />
        <Container>
          <PcbDivider align="left" />
        </Container>
        <FaqSection />
        <FinalCta />
      </main>
      <MobileStickyBar />
    </>
  );
}
