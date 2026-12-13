import Link from "next/link";
import { Container } from "@/components/ui/container";
import { FOOTER_GROUPS } from "@/lib/navigation";
import { BrandMark } from "./brand-mark";
import { PcbDivider } from "./pcb-divider";

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="pt-16 pb-10">
      <Container>
        <PcbDivider align="right" />
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 pt-12 md:grid-cols-[1.4fr_repeat(3,1fr)] md:gap-8">
          <div className="col-span-2 max-w-xs md:col-span-1">
            <Link href="/" aria-label="VagaLab, về trang chủ" className="inline-flex h-11 items-center">
              <BrandMark />
            </Link>
            <p className="mono-label mt-3 text-accent-gold">Tap. Connect. Share.</p>
            <p className="mt-3 text-[15px]">
              Công nghệ mang bản sắc. Studio R&amp;D micro-hardware và PCB Art độc lập tại Việt Nam.
            </p>
          </div>
          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="mono-label text-text-secondary">{group.title}</h2>
              <ul className="mt-3">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-11 items-center text-[15px] text-text-primary/90 transition-colors hover:text-accent-gold"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-2 border-t border-border-subtle pt-6 md:flex-row md:items-center md:justify-between">
          <p className="mono-label text-text-secondary">© {year} VagaLab · REV 1.1</p>
          <p className="text-[13px] text-text-secondary">Hình ảnh sản phẩm trên trang là mô phỏng. Sản phẩm đang ở giai đoạn mẫu thử.</p>
        </div>
      </Container>
    </footer>
  );
}
