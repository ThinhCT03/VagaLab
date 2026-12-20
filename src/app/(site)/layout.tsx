import { SiteShell } from "@/components/layout/site-shell";

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <SiteShell locale="vi">{children}</SiteShell>;
}
