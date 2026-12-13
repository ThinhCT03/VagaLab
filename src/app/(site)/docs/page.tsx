import type { Metadata } from "next";
import { DocSectionView } from "@/components/docs/doc-section";
import { MobileStickyBar } from "@/components/layout/mobile-sticky-bar";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { SpecPlate } from "@/components/ui/spec-plate";
import { Toc } from "@/components/ui/toc";
import { DOC_SECTIONS } from "@/content/docs";
import { pageMetadata } from "@/lib/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Hướng dẫn sử dụng",
  description:
    "Cách chạm thẻ VagaLab Signature NFC Card trên iPhone và Android, quét mã QR dự phòng, kích hoạt, đổi đường dẫn, quản lý PIN, báo mất và chuyển giao thẻ.",
});

const TOC = DOC_SECTIONS.map((s) => ({ id: s.id, index: s.index, label: s.short }));

export default function DocsPage() {
  return (
    <>
      <main id="main">
        <PageHero
          route="/docs"
          label="Hướng dẫn"
          title={
            <>
              Chạm thẻ đúng cách.
              <br />
              Kết nối dễ dàng.
            </>
          }
          lead={
            <p>
              Hướng dẫn dùng VagaLab Signature NFC Card trên điện thoại: chạm NFC, quét QR dự phòng và quản lý thẻ. Vị trí
              ăng-ten NFC khác nhau theo từng dòng máy, nên hãy thử vài vị trí trước khi chuyển sang mã QR.
            </p>
          }
          aside={
            <div>
              <p className="mono-label flex items-center gap-2.5 text-text-primary" data-testid="docs-status">
                <span aria-hidden="true" className="size-2 rounded-full border border-text-secondary" />
                Thẻ chưa phát hành · trang quản lý chưa hoạt động
              </p>
              <SpecPlate
                className="mt-5"
                caption="Bạn cần"
                rows={[
                  { key: "Điện thoại", value: "Có NFC, hoặc có camera để quét QR" },
                  { key: "Kết nối", value: "Internet để mở trang" },
                  { key: "Ứng dụng", value: "Không cần cài thêm" },
                  { key: "Tài khoản", value: "Không cần, chỉ mã thẻ và PIN" },
                ]}
              />
            </div>
          }
        />

        <Container className="pb-20 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14 xl:gap-20">
          <aside className="pt-12 md:pt-16">
            <Toc items={TOC} variant="rail" />
          </aside>
          <div>
            <Toc items={TOC} variant="disclosure" className="mt-8" />
            {DOC_SECTIONS.map((section) => (
              <DocSectionView key={section.id} section={section} />
            ))}
          </div>
        </Container>
      </main>
      <MobileStickyBar />
    </>
  );
}
