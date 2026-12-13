import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Hướng dẫn" };

export default function DocsPage() {
  return (
    <PagePlaceholder
      route="/docs"
      title="Hướng dẫn sử dụng"
      description="Hướng dẫn kích hoạt, cập nhật đường dẫn và báo mất thẻ sẽ được đăng tại đây."
    />
  );
}
