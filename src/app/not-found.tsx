import type { Metadata } from "next";
import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Không tìm thấy trang",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <>
      <header className="border-b border-border-subtle">
        <Container className="flex h-[var(--nav-height)] items-center">
          <Link href="/" aria-label="VagaLab, về trang chủ" className="-ml-1 inline-flex h-11 items-center px-1">
            <BrandMark />
          </Link>
        </Container>
      </header>
      <main id="main" className="py-24 md:py-32">
        <Container className="max-w-3xl">
          <p className="mono-label text-text-secondary">404 · Không có tuyến này</p>
          <h1 className="mt-5 text-[36px] leading-[1.15] font-bold tracking-[-0.02em] text-text-primary md:text-[56px]">
            Không tìm thấy trang
          </h1>
          <p className="mt-6 text-[17px]">Đường dẫn không tồn tại hoặc đã thay đổi.</p>
          <Link href="/" className={`${buttonVariants({ variant: "secondary", size: "lg" })} mt-10`}>
            Về trang chủ VagaLab
          </Link>
        </Container>
      </main>
    </>
  );
}
