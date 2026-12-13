import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";

/** Public storefront chrome for /, /docs, /b2b and /privacy. */
export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  );
}
