import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = {
  title: "Quản lý thẻ",
  robots: { index: false, follow: false },
};

export default function ManagePage() {
  return (
    <PagePlaceholder
      route="/manage"
      title="Quản lý thẻ"
      description="Cổng quản lý bằng ID và PIN của thẻ chưa được mở."
    />
  );
}
