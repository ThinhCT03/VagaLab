import { ManagePage, manageMetadata } from "@/components/pages/manage-page";

export const metadata = manageMetadata("vi");

export default function Page() {
  return <ManagePage locale="vi" />;
}
