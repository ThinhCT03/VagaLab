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
import { USE_CASES } from "@/content/b2b";
import { resolveInquiry } from "@/lib/inquiry";
import { pageMetadata } from "@/lib/metadata";
import { publicConfig } from "@/lib/public-config";
import { cn } from "@/lib/utils";

export const metadata: Metadata = pageMetadata({
  title: "Doanh nghiệp",
  description:
    "VagaLab Signature NFC Card cho doanh nghiệp: danh thiếp nhân viên, quà tặng, hội nghị và hackathon. Xem thử thương hiệu trên thẻ và soạn yêu cầu báo giá.",
});

export default function B2bPage() {
  const view = resolveInquiry(publicConfig);
  return (
    <>
      <main id="main">
        <section aria-labelledby="b2b-title" className="relative overflow-hidden border-b border-border-subtle pt-12 pb-14 md:pt-16 md:pb-20">
          <Container className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <p className="mono-label flex items-center gap-3 text-text-secondary" data-testid="route-label">
                <span className="text-accent-gold">/b2b</span>
                <span aria-hidden="true" className="h-px w-6 bg-border-subtle" />
                <span>Doanh nghiệp</span>
              </p>
              <h1
                id="b2b-title"
                className="mt-5 text-[clamp(28px,8vw,34px)] leading-[1.14] font-bold tracking-[-0.012em] text-balance text-text-primary sm:text-[44px] lg:text-[40px] xl:text-[52px]"
              >
                Mang thương hiệu của bạn lên từng đường mạch.
              </h1>
              <p className="mt-6 max-w-[46ch] text-[17px] leading-[1.65] md:text-[18px]">
                Biến danh thiếp và quà tặng doanh nghiệp thành một trải nghiệm công nghệ mang dấu ấn riêng.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#yeu-cau" className={cn(buttonVariants({ size: "lg" }), "max-sm:flex-1")}>
                  Soạn yêu cầu báo giá
                </a>
                <a href="#ung-dung" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "max-sm:flex-1")}>
                  Xem ứng dụng
                </a>
              </div>
              <ul aria-label="Thông số" className="mono-label mt-8 flex flex-wrap gap-x-5 gap-y-2 text-text-secondary">
                {["VL-SC1", "85,6 × 54 mm", "NFC + QR", "Chưa mở bán"].map((item) => (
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
                    title="Minh họa thẻ VagaLab Signature NFC Card in tên thương hiệu của doanh nghiệp trên bo mạch đen mờ, đường đồng ENIG và vùng chạm NFC."
                  />
                }
              />
            </div>
          </Container>
        </section>

        <Section id="ung-dung" index="01" label="Ứng dụng" title="Một tấm thẻ, nhiều khoảnh khắc thương hiệu.">
          <p className="mt-6 max-w-2xl text-[17px]">
            Thẻ mở đúng nội dung bạn chọn bằng một lần chạm hoặc quét QR, và nội dung đó có thể đổi sau khi đã trao thẻ.
          </p>
          <UseCaseTrace items={USE_CASES} />
        </Section>

        <Container>
          <PcbDivider align="right" />
        </Container>

        <Section id="tuy-bien" index="02" label="Tùy biến" title="Những gì có thể mang dấu ấn riêng.">
          <p className="mt-6 max-w-2xl text-[17px]">
            Phân biệt rõ phần đã có trong thiết kế, phần đề xuất cần làm mẫu và dịch vụ phần mềm sau này. Mọi tùy biến phần
            cứng cần bản vẽ được duyệt và mẫu thử đạt kiểm tra trước khi xác nhận đơn.
          </p>
          <CustomizationSheet />
        </Section>

        <Container>
          <PcbDivider align="left" />
        </Container>

        <Section id="yeu-cau" index="03" label="Yêu cầu báo giá" title="Kể cho VagaLab về dự án của bạn.">
          <p className="mt-6 max-w-2xl text-[17px]">
            Đơn đặt thẻ số lượng lớn là đơn phần cứng, tách riêng với gói phần mềm Business chưa triển khai. Chưa có số lượng
            tối thiểu, giá sỉ hay thời gian sản xuất được công bố: mọi thông tin đó sẽ được trao đổi khi có mẫu thử.
          </p>
          <div className="mt-12 md:mt-16">
            <InquiryPanel view={view} firstStep="Chọn mục đích, số lượng và nhận diện" composer={<B2bComposer />} />
          </div>
          <p className="mt-10 text-[14px] text-text-secondary">
            Cần một hoặc vài thẻ cho cá nhân?{" "}
            <Link href="/#lien-he" className="inline-flex min-h-11 items-center text-accent-gold underline-offset-4 hover:underline">
              Hỏi ngày mở bán thẻ lẻ
            </Link>
          </p>
        </Section>
      </main>
      <MobileStickyBar />
    </>
  );
}
