import { DocsPage, docsMetadata } from "@/components/pages/docs-page";

export const metadata = docsMetadata("en");

export default function Page() {
  return <DocsPage locale="en" />;
}
