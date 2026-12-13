import type { Metadata } from "next";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata: Metadata = { title: "Doanh nghiệp" };

export default function B2bPage() {
  return (
    <PagePlaceholder
      route="/b2b"
      title="Dành cho doanh nghiệp"
      description="Thông tin đặt theo lô cho doanh nghiệp sẽ được đăng tại đây."
    />
  );
}
