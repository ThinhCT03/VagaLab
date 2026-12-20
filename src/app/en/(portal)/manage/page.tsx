import { ManagePage, manageMetadata } from "@/components/pages/manage-page";

export const metadata = manageMetadata("en");

export default function Page() {
  return <ManagePage locale="en" />;
}
