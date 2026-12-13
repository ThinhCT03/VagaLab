import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { BrandMark } from "./brand-mark";

/** Minimal header for the owner portal. Kept separate from storefront navigation. */
export function PortalHeader() {
  return (
    <header className="border-b border-border-subtle">
      <Container className="flex h-[var(--nav-height)] items-center justify-between">
        <Link href="/" aria-label="VagaLab, về trang chủ" className="-ml-1 inline-flex h-11 items-center px-1">
          <BrandMark />
        </Link>
        <Link href="/" className={buttonVariants({ variant: "ghost", size: "md" })}>
          <ArrowLeft aria-hidden="true" />
          Về trang chủ
        </Link>
      </Container>
    </header>
  );
}
