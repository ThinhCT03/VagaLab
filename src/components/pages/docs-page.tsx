import type { Metadata } from "next";
import { DocSectionView } from "@/components/docs/doc-section";
import { MobileStickyBar } from "@/components/layout/mobile-sticky-bar";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { SpecPlate } from "@/components/ui/spec-plate";
import { Toc } from "@/components/ui/toc";
import { docSections } from "@/content/localized";
import { type Locale, translator } from "@/lib/i18n";
import { pageMetadata } from "@/lib/metadata";

export function docsMetadata(locale: Locale): Metadata {
  const t = translator(locale);
  return pageMetadata({
    locale,
    title: t("Hướng dẫn sử dụng", "User guide"),
    description: t(
      "Cách chạm thẻ VagaLab Signature NFC Card trên iPhone và Android, quét mã QR dự phòng, kích hoạt, đổi đường dẫn, quản lý PIN, báo mất và chuyển giao thẻ.",
      "How to tap the VagaLab Signature NFC Card on iPhone and Android, scan the backup QR code, activate the card, change its link, manage the PIN, report it lost and hand it over.",
    ),
  });
}

export function DocsPage({ locale }: { locale: Locale }) {
  const t = translator(locale);
  const sections = docSections(locale);
  const toc = sections.map((s) => ({ id: s.id, index: s.index, label: s.short }));
  return (
    <>
      <main id="main">
        <PageHero
          route="/docs"
          label={t("Hướng dẫn", "Guides")}
          title={
            <>
              {t("Chạm thẻ đúng cách.", "Tap the right way.")}
              <br />
              {t("Kết nối dễ dàng.", "Connect with ease.")}
            </>
          }
          lead={
            <p>
              {t(
                "Hướng dẫn dùng VagaLab Signature NFC Card trên điện thoại: chạm NFC, quét QR dự phòng và quản lý thẻ. Vị trí ăng-ten NFC khác nhau theo từng dòng máy, nên hãy thử vài vị trí trước khi chuyển sang mã QR.",
                "How to use the VagaLab Signature NFC Card with a phone: tapping with NFC, scanning the backup QR code and managing the card. The NFC antenna sits in a different place on each phone model, so try a few positions before switching to the QR code.",
              )}
            </p>
          }
          aside={
            <div>
              <p className="mono-label flex items-center gap-2.5 text-text-primary" data-testid="docs-status">
                <span aria-hidden="true" className="size-2 rounded-full border border-text-secondary" />
                {t("Thẻ chưa phát hành · trang quản lý chưa hoạt động", "Cards not released · management page not live yet")}
              </p>
              <SpecPlate
                className="mt-5"
                caption={t("Bạn cần", "What you need")}
                rows={[
                  { key: t("Điện thoại", "Phone"), value: t("Có NFC, hoặc có camera để quét QR", "With NFC, or a camera to scan the QR code") },
                  { key: t("Kết nối", "Connection"), value: t("Internet để mở trang", "Internet access to open the page") },
                  { key: t("Ứng dụng", "App"), value: t("Không cần cài thêm", "Nothing to install") },
                  { key: t("Tài khoản", "Account"), value: t("Không cần, chỉ mã thẻ và PIN", "None, just the card ID and PIN") },
                ]}
              />
            </div>
          }
        />

        <Container className="pb-20 lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-14 xl:gap-20">
          <aside className="pt-12 md:pt-16">
            <Toc items={toc} locale={locale} variant="rail" />
          </aside>
          <div>
            <Toc items={toc} locale={locale} variant="disclosure" className="mt-8" />
            {sections.map((section) => (
              <DocSectionView key={section.id} section={section} locale={locale} />
            ))}
          </div>
        </Container>
      </main>
      <MobileStickyBar locale={locale} />
    </>
  );
}
