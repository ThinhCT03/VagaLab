import type { Metadata } from "next";
import { ManageApp } from "@/components/portal/manage-app";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Quản lý thẻ",
  robots: { index: false, follow: false },
};

/**
 * Owner portal (docs/SPEC.md `/manage`). A static shell: the session is restored in the browser
 * from the same-origin API, which is the only authority on who is signed in.
 */
export default function ManagePage() {
  return (
    <main id="main" className="py-12 md:py-20">
      <Container className="max-w-[560px]">
        <p className="mono-label text-text-secondary" data-testid="route-label">
          /manage
        </p>
        <h1 className="mt-4 text-[32px] leading-[1.15] font-bold tracking-[-0.02em] text-text-primary md:text-[44px]">Quản lý thẻ</h1>
        <div className="mt-8 rounded-md border border-border-subtle bg-bg-surface p-5 md:p-8">
          <ManageApp />
          <noscript>
            <p className="text-[15px] text-text-primary">Trang quản lý cần JavaScript để đăng nhập an toàn. Hãy bật JavaScript rồi tải lại trang.</p>
          </noscript>
        </div>
        <p className="mt-6 text-[14px]">
          Quên PIN? VagaLab không thể xem hay khôi phục PIN. Khi đã đổi PIN, PIN trong phong bì không còn dùng được.
        </p>
      </Container>
    </main>
  );
}
