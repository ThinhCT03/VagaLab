/**
 * Single navigation source for navbar, mobile menu and footer, in both languages.
 * Every href must resolve to an existing route or anchor on the home page.
 */
import { type Locale, localizedPath, translator } from "./i18n";

export type NavItem = {
  label: string;
  href: string;
  kind: "section" | "page" | "portal";
};

export const SECTION_IDS = {
  hardware: "hardware",
  playground: "playground",
  pricing: "pricing",
  faq: "faq",
  contact: "lien-he",
} as const;

export type Navigation = {
  primary: readonly NavItem[];
  portal: NavItem;
  footer: readonly { title: string; items: readonly NavItem[] }[];
};

function build(locale: Locale): Navigation {
  const t = translator(locale);
  const item = (label: string, href: string, kind: NavItem["kind"]): NavItem => ({ label, href: localizedPath(href, locale), kind });
  const guides = item(t("Hướng dẫn", "Guides"), "/docs", "page");
  const business = item(t("Doanh nghiệp", "Business"), "/b2b", "page");
  const portal = item(t("Quản lý thẻ", "Manage card"), "/manage", "portal");
  const sections = [
    item(t("Phần cứng", "Hardware"), `/#${SECTION_IDS.hardware}`, "section"),
    item(t("Tính năng", "Features"), `/#${SECTION_IDS.playground}`, "section"),
    item(t("Bảng giá", "Pricing"), `/#${SECTION_IDS.pricing}`, "section"),
  ];
  return {
    primary: [...sections, guides, business],
    portal,
    footer: [
      {
        title: t("Sản phẩm", "Product"),
        items: [
          ...sections,
          item(t("Hỏi đáp", "FAQ"), `/#${SECTION_IDS.faq}`, "section"),
          item(t("Liên hệ", "Contact"), `/#${SECTION_IDS.contact}`, "section"),
        ],
      },
      { title: t("Hỗ trợ", "Support"), items: [guides, portal] },
      { title: "Studio", items: [business, item(t("Quyền riêng tư", "Privacy"), "/privacy", "page")] },
    ],
  };
}

const NAVIGATION: Record<Locale, Navigation> = { vi: build("vi"), en: build("en") };

export function navigation(locale: Locale): Navigation {
  return NAVIGATION[locale];
}
