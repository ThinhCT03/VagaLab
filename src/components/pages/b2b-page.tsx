import type { Metadata } from "next";
import Link from "next/link";
import { B2bComposer } from "@/components/b2b/b2b-composer";
import { BrandPreview } from "@/components/b2b/brand-preview";
import { CustomizationSheet } from "@/components/b2b/customization-sheet";
import { UseCaseTrace } from "@/components/b2b/use-case-trace";
import { InquiryPanel } from "@/components/inquiry/inquiry-panel";
import { MobileStickyBar } from "@/components/layout/mobile-sticky-bar";
import { PcbDivider } from "@/components/layout/pcb-divider";
import { PcbCardArt } from "@/components/landing/pcb-card/pcb-card-art";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { b2bContent } from "@/content/localized";
import { type Locale, localizedPath, translator } from "@/lib/i18n";
import { resolveInquiry } from "@/lib/inquiry";
import { pageMetadata } from "@/lib/metadata";
import { publicConfig } from "@/lib/public-config";
import { cn } from "@/lib/utils";

export function b2bMetadata(locale: Locale): Metadata {
  const t = translator(locale);
  return pageMetadata({
    locale,
    title: t("Doanh nghiệp", "Business"),
    description: t(
      "VagaLab Signature NFC Card cho doanh nghiệp: danh thiếp nhân viên, quà tặng, hội nghị và hackathon. Xem thử thương hiệu trên thẻ và soạn yêu cầu báo giá.",
      "VagaLab Signature NFC Card for business: staff cards, gifts, conferences and hackathons. Preview your brand on the card and write a quote request.",
    ),
  });
}

export function B2bPage({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const view = resolveInquiry(publicConfig, locale);
  return (
    <>
      <main id="main">
        <section aria-labelledby="b2b-title" className="relative overflow-hidden border-b border-border-subtle pt-12 pb-14 md:pt-16 md:pb-20">
          <Container className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <p className="mono-label flex items-center gap-3 text-text-secondary" data-testid="route-label">
                <span className="text-accent-gold">/b2b</span>
                <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
                <span>{t("Doanh nghiệp", "Business")}</span>
              </p>
              <h1
                id="b2b-title"
                className="mt-5 text-[clamp(28px,8vw,34px)] leading-[1.14] font-bold tracking-[-0.012em] text-balance text-text-primary sm:text-[44px] lg:text-[40px] xl:text-[52px]"
              >
                {t("Mang thương hiệu của bạn lên từng đường mạch.", "Put your brand on every trace.")}
              </h1>
              <p className="mt-6 max-w-[46ch] text-[17px] leading-[1.65] md:text-[18px]">
                {t(
                  "Biến danh thiếp và quà tặng doanh nghiệp thành một trải nghiệm công nghệ mang dấu ấn riêng.",
                  "Turn business cards and corporate gifts into a piece of technology that is unmistakably yours.",
                )}
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#yeu-cau" className={cn(buttonVariants({ size: "lg" }), "max-sm:flex-1")}>
                  {t("Soạn yêu cầu báo giá", "Write a quote request")}
                </a>
                <a href="#ung-dung" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "max-sm:flex-1")}>
                  {t("Xem ứng dụng", "See use cases")}
                </a>
              </div>
              <ul aria-label={t("Thông số", "Specifications")} className="mono-label mt-8 flex flex-wrap gap-x-5 gap-y-2 text-text-secondary">
                {["VL-SC1", t("85,6 × 54 mm", "85.6 × 54 mm"), "NFC + QR", t("Chưa mở bán", "Not on sale yet")].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-1 bg-accent-gold/70" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:-mr-6">
              <BrandPreview
                art={
                  <PcbCardArt
                    branding="none"
                    title={t(
                      "Minh họa thẻ VagaLab Signature NFC Card in tên thương hiệu của doanh nghiệp trên bo mạch đen mờ, đường đồng ENIG và vùng chạm NFC.",
                      "Illustration of a VagaLab Signature NFC Card with a company's brand name on a matte black board, with ENIG copper traces and the NFC touch zone.",
                    )}
                  />
                }
              />
            </div>
          </Container>
        </section>

        <Section id="ung-dung" index="01" label={t("Ứng dụng", "Use cases")} title={t("Một tấm thẻ, nhiều khoảnh khắc thương hiệu.", "One card, many brand moments.")}>
          <p className="mt-6 max-w-2xl text-[17px]">
            {t(
              "Thẻ mở đúng nội dung bạn chọn bằng một lần chạm hoặc quét QR, và nội dung đó có thể đổi sau khi đã trao thẻ.",
              "One tap or one QR scan opens exactly the content you choose, and you can change it after the cards have been handed out.",
            )}
          </p>
          <UseCaseTrace items={b2bContent(locale).useCases} />
        </Section>

        <Container>
          <PcbDivider align="right" />
        </Container>

        <Section id="tuy-bien" index="02" label={t("Tùy biến", "Customisation")} title={t("Những gì có thể mang dấu ấn riêng.", "What can carry your own mark.")}>
          <p className="mt-6 max-w-2xl text-[17px]">
            {t(
              "Phân biệt rõ phần đã có trong thiết kế, phần đề xuất cần làm mẫu và dịch vụ phần mềm sau này. Mọi tùy biến phần cứng cần bản vẽ được duyệt và mẫu thử đạt kiểm tra trước khi xác nhận đơn.",
              "We separate what is already in the design, what is proposed and needs samples, and the software service planned for later. Any hardware customisation needs an approved drawing and a sample that passes testing before an order is confirmed.",
            )}
          </p>
          <CustomizationSheet locale={locale} />
        </Section>

        <Container>
          <PcbDivider align="left" />
        </Container>

        <Section id="yeu-cau" index="03" label={t("Yêu cầu báo giá", "Quote request")} title={t("Kể cho VagaLab về dự án của bạn.", "Tell VagaLab about your project.")}>
          <p className="mt-6 max-w-2xl text-[17px]">
            {t(
              "Đơn đặt thẻ số lượng lớn là đơn phần cứng, tách riêng với gói phần mềm Business chưa triển khai. Chưa có số lượng tối thiểu, giá sỉ hay thời gian sản xuất được công bố: mọi thông tin đó sẽ được trao đổi khi có mẫu thử.",
              "A bulk card order is a hardware order, separate from the Business software plan, which is not available yet. No minimum quantity, wholesale price or production time has been announced: we will discuss these once samples exist.",
            )}
          </p>
          <div className="mt-12 md:mt-16">
            <InquiryPanel view={view} locale={locale} firstStep={t("Chọn mục đích, số lượng và nhận diện", "Choose the purpose, quantity and branding")} composer={<B2bComposer />} />
          </div>
          <p className="mt-10 text-[14px] text-text-secondary">
            {t("Cần một hoặc vài thẻ cho cá nhân?", "Need one or a few cards for yourself?")}{" "}
            <Link href={localizedPath("/#lien-he", locale)} className="inline-flex min-h-11 items-center text-accent-gold underline-offset-4 hover:underline">
              {t("Hỏi ngày mở bán thẻ lẻ", "Ask when single cards go on sale")}
            </Link>
          </p>
        </Section>
      </main>
      <MobileStickyBar locale={locale} />
    </>
  );
}
