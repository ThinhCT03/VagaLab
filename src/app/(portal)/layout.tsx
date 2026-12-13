import { PortalHeader } from "@/components/layout/portal-header";

/** Owner portal chrome. Separate from storefront navigation (docs/DESIGN_SYSTEM.md). */
export default function PortalLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <>
      <PortalHeader />
      {children}
    </>
  );
}
