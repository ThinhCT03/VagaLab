import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { PORTAL_NAV, PRIMARY_NAV } from "@/lib/navigation";
import { BrandMark } from "./brand-mark";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";

/** Storefront navigation. Solid surface with a single hairline; no blur or floating chrome. */
export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-bg-primary">
      <Container className="flex h-[var(--nav-height)] items-center justify-between gap-6">
        <Link href="/" aria-label="VagaLab, về trang chủ" className="-ml-1 inline-flex h-11 items-center rounded-md px-1">
          <BrandMark />
        </Link>

        <nav aria-label="Điều hướng chính" className="hidden lg:block">
          <NavLinks items={PRIMARY_NAV} />
        </nav>

        <div className="hidden lg:block">
          <Link href={PORTAL_NAV.href} className={buttonVariants({ variant: "secondary", size: "md" })}>
            {PORTAL_NAV.label}
          </Link>
        </div>

        <div className="lg:hidden">
          <MobileNav items={PRIMARY_NAV} portal={PORTAL_NAV} />
        </div>
      </Container>
    </header>
  );
}
