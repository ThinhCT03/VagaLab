import type { Metadata } from "next";

/**
 * Page metadata with matching Open Graph text. Deliberately no `url`, image or structured data:
 * the production origin and social artwork are not confirmed yet.
 */
export function pageMetadata({ title, description }: { title: string; description: string }): Metadata {
  return {
    title,
    description,
    openGraph: {
      title: `${title} · VagaLab`,
      description,
      siteName: "VagaLab",
      locale: "vi_VN",
      type: "website",
    },
  };
}
