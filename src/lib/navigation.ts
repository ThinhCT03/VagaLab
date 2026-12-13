/**
 * Single navigation source for navbar, mobile menu and footer.
 * Every href must resolve to an existing route or anchor on the home page.
 */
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

export const PRIMARY_NAV: readonly NavItem[] = [
  { label: "Phần cứng", href: `/#${SECTION_IDS.hardware}`, kind: "section" },
  { label: "Tính năng", href: `/#${SECTION_IDS.playground}`, kind: "section" },
  { label: "Bảng giá", href: `/#${SECTION_IDS.pricing}`, kind: "section" },
  { label: "Hướng dẫn", href: "/docs", kind: "page" },
  { label: "Doanh nghiệp", href: "/b2b", kind: "page" },
];

export const PORTAL_NAV: NavItem = { label: "Quản lý thẻ", href: "/manage", kind: "portal" };

export const FOOTER_GROUPS: readonly { title: string; items: readonly NavItem[] }[] = [
  {
    title: "Sản phẩm",
    items: [
      ...PRIMARY_NAV.filter((item) => item.kind === "section"),
      { label: "Hỏi đáp", href: `/#${SECTION_IDS.faq}`, kind: "section" },
      { label: "Liên hệ", href: `/#${SECTION_IDS.contact}`, kind: "section" },
    ],
  },
  {
    title: "Hỗ trợ",
    items: [{ label: "Hướng dẫn", href: "/docs", kind: "page" }, PORTAL_NAV],
  },
  {
    title: "Studio",
    items: [
      { label: "Doanh nghiệp", href: "/b2b", kind: "page" },
      { label: "Quyền riêng tư", href: "/privacy", kind: "page" },
    ],
  },
];
