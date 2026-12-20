import { PortalShell } from "@/components/layout/site-shell";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <PortalShell locale="vi">{children}</PortalShell>;
}
