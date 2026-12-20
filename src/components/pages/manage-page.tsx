import type { Metadata } from "next";
import { ManageApp } from "@/components/portal/manage-app";
import { Container } from "@/components/ui/container";
import { type Locale, translator } from "@/lib/i18n";

export function manageMetadata(locale: Locale): Metadata {
  return { title: translator(locale)("Quản lý thẻ", "Manage your card"), robots: { index: false, follow: false } };
}

/**
 * Owner portal (docs/SPEC.md `/manage`). A static shell: the session is restored in the browser
 * from the same-origin API, which is the only authority on who is signed in. A narrow column for
 * sign-in widens once a card is open (data-view, set by ManageApp).
 */
export function ManagePage({ locale }: { locale: Locale }) {
  const t = translator(locale);
  return (
    <main id="main" className="py-10 md:py-14">
      <Container className="max-w-[560px] has-data-[view=signed-in]:max-w-[1200px]">
        <h1 className="text-[28px] leading-[1.2] font-bold tracking-[-0.02em] text-text-primary md:text-[34px]">
          {t("Quản lý thẻ", "Manage your card")}
        </h1>
        <div className="mt-6">
          <ManageApp />
          <noscript>
            <p className="mt-4 text-[15px] text-text-primary">
              {t(
                "Trang quản lý cần JavaScript để đăng nhập an toàn. Hãy bật JavaScript rồi tải lại trang.",
                "Card management needs JavaScript to sign in safely. Turn JavaScript on and reload the page.",
              )}
            </p>
          </noscript>
        </div>
        <p className="mt-6 max-w-[70ch] text-[14px]">
          {t(
            "Quên PIN? VagaLab không thể xem hay khôi phục PIN. Khi đã đổi PIN, PIN trong phong bì không còn dùng được.",
            "Forgot your PIN? VagaLab cannot see or recover it. Once you change it, the PIN in the envelope no longer works.",
          )}
        </p>
      </Container>
    </main>
  );
}
