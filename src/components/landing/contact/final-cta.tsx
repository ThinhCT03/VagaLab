import { Container } from "@/components/ui/container";
import { type Locale, translator } from "@/lib/i18n";
import { resolveInquiry } from "@/lib/inquiry";
import { SECTION_IDS } from "@/lib/navigation";
import { INQUIRY_PRODUCTS, publicConfig } from "@/lib/public-config";
import { InquiryPanel } from "@/components/inquiry/inquiry-panel";
import { InquiryComposer } from "./inquiry-composer";

/**
 * Closing section: one question, one sentence and the inquiry flow. The graphic is the card's
 * NFC antenna redrawn as hairlines, running off the right edge. No counters, scarcity or reviews.
 */
export function FinalCta({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const view = resolveInquiry(publicConfig, locale);
  const headingId = `${SECTION_IDS.contact}-title`;
  return (
    <section
      id={SECTION_IDS.contact}
      aria-labelledby={headingId}
      className="relative overflow-hidden border-t border-border-subtle py-20 md:py-28"
    >
      <AntennaTrace className="pointer-events-none absolute top-10 -right-[150px] w-[300px] opacity-50 sm:-right-[130px] sm:w-[340px] md:top-12 md:-right-[140px] md:w-[360px] md:opacity-100 lg:top-10 lg:-right-[60px] lg:w-[440px]" />
      <Container className="relative">
        <p className="mono-label flex items-center gap-3 text-text-secondary">
          <span className="text-accent-gold">05</span>
          <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
          <span>{t("Liên hệ", "Contact")}</span>
        </p>
        <h2
          id={headingId}
          className="mt-6 max-w-[13ch] text-[36px] leading-[1.12] font-bold tracking-[-0.012em] text-balance text-text-primary sm:text-[48px] lg:text-[60px]"
        >
          {t("Sẵn sàng cho lần chạm đầu tiên?", "Ready for the first tap?")}
        </h2>
        <p className="mt-6 max-w-[34ch] text-[18px] leading-[1.6] text-text-primary/85 md:text-[20px]">
          {t(
            "Trở thành một trong những người đầu tiên trải nghiệm VagaLab Signature NFC Card.",
            "Be one of the first to try the VagaLab Signature NFC Card.",
          )}
        </p>
        <p aria-hidden="true" className="mono-label mt-8 hidden text-text-secondary md:block">
          13.56 MHz · {INQUIRY_PRODUCTS[0].sku}
        </p>
        <div className="mt-14 md:mt-20">
          <InquiryPanel
            view={view}
            locale={locale}
            firstStep={t("Chọn sản phẩm và số lượng", "Choose the product and quantity")}
            composer={<InquiryComposer products={INQUIRY_PRODUCTS} intent={view.intent} />}
          />
        </div>
      </Container>
    </section>
  );
}

const RINGS = [
  { half: 186, radius: 58 },
  { half: 164, radius: 50 },
  { half: 142, radius: 42 },
  { half: 120, radius: 34 },
] as const;

/** Four antenna turns as gold hairlines, a lead-out trace with a 45° jog and one via pad. */
function AntennaTrace({ className }: { className?: string }) {
  const c = 200;
  return (
    <svg aria-hidden="true" viewBox="0 0 400 400" fill="none" className={className}>
      {RINGS.map(({ half, radius }, i) => (
        <rect
          key={half}
          x={c - half}
          y={c - half}
          width={half * 2}
          height={half * 2}
          rx={radius}
          stroke="var(--accent-gold)"
          strokeOpacity={0.5 - i * 0.08}
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d={`M${c - RINGS[3].half} 262 H40 L22 280 H0`}
        stroke="var(--accent-gold)"
        strokeOpacity="0.45"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={c - RINGS[3].half} cy="262" r="5" fill="var(--bg-primary)" stroke="var(--accent-gold)" strokeWidth="1.5" />
    </svg>
  );
}
