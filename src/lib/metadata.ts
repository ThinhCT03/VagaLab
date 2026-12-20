import type { Metadata } from "next";
import type { Locale } from "./i18n";

/**
 * Page metadata with matching Open Graph text. Deliberately no `url`, image or structured data:
 * the production origin and social artwork are not confirmed yet.
 */
export function pageMetadata({ title, description, locale }: { title: string; description: string; locale: Locale }): Metadata {
  return {
    title,
    description,
    openGraph: {
      title: `${title} · VagaLab`,
      description,
      siteName: "VagaLab",
      locale: locale === "en" ? "en_US" : "vi_VN",
      type: "website",
    },
  };
}
