import { Container } from "@/components/ui/container";

type PagePlaceholderProps = {
  /** Machine-readable route label, rendered in mono. */
  route: string;
  title: string;
  description: string;
};

/**
 * Placeholder body for routes whose content arrives in later slices.
 * Makes no product, price or hardware claims. Navigation comes from the surrounding layout.
 */
export function PagePlaceholder({ route, title, description }: PagePlaceholderProps) {
  return (
    <main id="main" className="py-20 md:py-28">
      <Container className="max-w-3xl">
        <p className="mono-label text-text-secondary" data-testid="route-label">
          {route}
        </p>
        <h1 className="mt-5 text-[36px] leading-[1.15] font-bold tracking-[-0.02em] text-text-primary md:text-[56px]">
          {title}
        </h1>
        <p className="mt-6 max-w-prose text-[17px]">{description}</p>
        <p className="mt-10 border-t border-border-subtle pt-4 text-[15px]">
          Trang đang được xây dựng. Chưa nhận đặt hàng hoặc kích hoạt thẻ.
        </p>
      </Container>
    </main>
  );
}
