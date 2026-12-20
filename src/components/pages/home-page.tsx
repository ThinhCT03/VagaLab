import { PcbDivider } from "@/components/layout/pcb-divider";
import { MobileStickyBar } from "@/components/layout/mobile-sticky-bar";
import { FinalCta } from "@/components/landing/contact/final-cta";
import { FaqSection } from "@/components/landing/faq/faq-section";
import { Hero } from "@/components/landing/hero";
import { PlaygroundSection } from "@/components/landing/playground/playground-section";
import { HardwareStub, PricingStub } from "@/components/landing/section-stubs";
import { Container } from "@/components/ui/container";
import type { Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/metadata";

/** The Vietnamese home page uses the defaults of the root layout. */
export const homeMetadataEn = {
  ...pageMetadata({
    locale: "en",
    title: "Signature NFC Card",
    description:
      "VagaLab Signature NFC Card: an NFC card made from a matte black PCB with ENIG copper traces. Tap it or scan the QR code to open a profile, a link or bank transfer details, and change the content at any time.",
  }),
  title: { absolute: "VagaLab · Signature NFC Card" },
};

export function HomePage({ locale }: { locale: Locale }) {
  return (
    <>
      <main id="main">
        <Hero locale={locale} />
        <Container>
          <PcbDivider align="left" />
        </Container>
        <HardwareStub locale={locale} />
        <Container>
          <PcbDivider align="center" />
        </Container>
        <PlaygroundSection locale={locale} />
        <Container>
          <PcbDivider align="right" />
        </Container>
        <PricingStub locale={locale} />
        <Container>
          <PcbDivider align="left" />
        </Container>
        <FaqSection locale={locale} />
        <FinalCta locale={locale} />
      </main>
      <MobileStickyBar locale={locale} />
    </>
  );
}
