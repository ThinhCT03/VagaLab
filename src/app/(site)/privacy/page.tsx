import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Quyền riêng tư" };

export default function PrivacyPage() {
  return (
    <PagePlaceholder
      route="/privacy"
      title="Quyền riêng tư"
      description="Chính sách xử lý dữ liệu sẽ được công bố tại đây trước khi dịch vụ nhận dữ liệu thật."
    />
  );
}
