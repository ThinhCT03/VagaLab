/**
 * Public, build-time configuration. Values are inlined by Next at build; rebuild after changes.
 * Never put secrets here. Unverified or malformed channels are hidden rather than shown as placeholders.
 */
import type { Locale } from "./i18n";

const CHANNEL_HOSTS = {
  zalo: ["zalo.me"],
  messenger: ["m.me"],
} as const;

export type ContactChannel = keyof typeof CHANNEL_HOSTS;

/** Accepts only plain HTTPS URLs on the channel's allow-listed hosts. Returns null otherwise. */
export function parseChannelUrl(channel: ContactChannel, raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const allowed: readonly string[] = CHANNEL_HOSTS[channel];
  if (!allowed.includes(url.hostname.toLowerCase())) return null;
  return url.toString();
}

export type PriceTier = {
  id: "basic" | "pro" | "business";
  name: string;
  /** Whole VND. A range is shown as "min–max". */
  price: number | { min: number; max: number };
  unit: string;
  /** Short availability tag, e.g. the planned launch year. */
  availability: string;
  features: readonly string[];
  footnote?: string;
  emphasis?: boolean;
};

export type PublicConfig = {
  contact: Record<ContactChannel, string | null>;
  /** Purchasing stays disabled until hardware, economics and service terms pass (docs/ROADMAP.md). */
  salesEnabled: false;
  /**
   * The amber LED may be described as lighting from RF energy without a battery: owner decision of
   * 13/12/2026 (docs/HARDWARE.md). Brightness and read range are still never quoted.
   */
  ledClaimsEnabled: true;
  /** Target prices from the Signature Series business model (docs/SPEC.md, docs/MARKET.md). */
  pricing: {
    status: string;
    note: string;
    tiers: readonly PriceTier[];
  };
};

export const PRICING: PublicConfig["pricing"] = {
  status: "Giá mục tiêu · chưa mở bán",
  note: "Giá mục tiêu cần kiểm chứng. Pro là tùy chọn; hết hạn Pro, chức năng Basic vẫn hoạt động. Bộ mica bảo vệ là phụ kiện tùy chọn, giá công bố sau.",
  tiers: [
    {
      id: "basic",
      name: "Basic",
      price: 149_000,
      unit: "Thanh toán một lần, gồm thẻ",
      availability: "2027",
      features: ["NFC + LED, QR dự phòng", "Đổi link miễn phí", "Bio cơ bản & vCard", "VietQR", "Chế độ báo mất", "Quản lý thẻ"],
    },
    {
      id: "pro",
      name: "Pro",
      price: 99_000,
      unit: "VNĐ/năm, chưa gồm thẻ",
      availability: "2027",
      emphasis: true,
      features: ["Toàn bộ Basic", "Hồ sơ Premium", "Smart Rules", "Bảng thống kê", "Lead Capture nâng cao", "Xuất dữ liệu CSV"],
    },
    {
      id: "business",
      name: "Business",
      price: { min: 99_000, max: 149_000 },
      unit: "VNĐ/thẻ/năm, chưa gồm thẻ",
      availability: "Tương lai",
      features: ["Nhận diện thương hiệu doanh nghiệp", "Trang quản trị", "Quản lý nhóm", "Cập nhật hàng loạt", "Xuất dữ liệu & CRM"],
      footnote: "Chưa thuộc kế hoạch 2027.",
    },
  ],
};

/** English wording for the same tiers. Prices, ids and emphasis always come from PRICING. */
const PRICING_EN: { status: string; note: string; tiers: Record<PriceTier["id"], Pick<PriceTier, "unit" | "availability" | "features" | "footnote">> } = {
  status: "Target prices · not on sale yet",
  note: "Target prices still have to be validated. Pro is optional; when Pro ends, the Basic features keep working. The acrylic protection set is an optional accessory, price to be announced.",
  tiers: {
    basic: {
      unit: "One-time payment, card included",
      availability: "2027",
      features: ["NFC + LED, backup QR code", "Free link changes", "Basic Bio & vCard", "VietQR", "Lost mode", "Card management"],
    },
    pro: {
      unit: "VND per year, card not included",
      availability: "2027",
      features: ["Everything in Basic", "Premium profile", "Smart Rules", "Statistics dashboard", "Advanced Lead Capture", "CSV export"],
    },
    business: {
      unit: "VND per card per year, card not included",
      availability: "Future",
      features: ["Company branding", "Admin dashboard", "Team management", "Bulk updates", "Data export & CRM"],
      footnote: "Not part of the 2027 plan.",
    },
  },
};

const PRICING_BY_LOCALE: Record<Locale, PublicConfig["pricing"]> = {
  vi: PRICING,
  en: { status: PRICING_EN.status, note: PRICING_EN.note, tiers: PRICING.tiers.map((tier) => ({ ...tier, ...PRICING_EN.tiers[tier.id] })) },
};

export function pricingFor(locale: Locale): PublicConfig["pricing"] {
  return PRICING_BY_LOCALE[locale];
}

export type InquiryProduct = {
  /** Short code used in copied inquiry messages. Proposed for the Rev 1.0 card; rename freely. */
  sku: string;
  name: string;
  note: string;
  noteEn: string;
};

/** Products a visitor can ask about. One today; the composer shows a choice once there are several. */
export const INQUIRY_PRODUCTS: readonly [InquiryProduct, ...InquiryProduct[]] = [
  { sku: "VL-SC1", name: "Signature NFC Card", note: "Gói Basic · gồm thẻ", noteEn: "Basic plan · card included" },
];

/**
 * Campaign codes that may appear in a copied inquiry (`?ma=`), for the video A/B test in
 * docs/MARKET.md. Only these exact identifiers are used; any other value is ignored, so a PIN,
 * Card ID or other free text can never reach a message. Add new codes here deliberately.
 */
export const CAMPAIGN_CODES = ["TIKTOK01", "REELS01", "DEMO01"] as const;
export type CampaignCode = (typeof CAMPAIGN_CODES)[number];

/** Retail inquiry quantity. Larger orders belong on the B2B page. */
export const INQUIRY_LIMITS = { minQuantity: 1, maxQuantity: 20 } as const;

const NUMBER: Record<Locale, Intl.NumberFormat> = { vi: new Intl.NumberFormat("vi-VN"), en: new Intl.NumberFormat("en-US") };

/** "149.000đ" or "99.000–149.000đ" for a range; with English separators "149,000đ". */
export function formatPrice(price: PriceTier["price"], locale: Locale = "vi"): string {
  const format = (value: number) => NUMBER[locale].format(value);
  return typeof price === "number" ? `${format(price)}đ` : `${format(price.min)}–${format(price.max)}đ`;
}

export const publicConfig: PublicConfig = {
  contact: {
    zalo: parseChannelUrl("zalo", process.env.NEXT_PUBLIC_ZALO_URL),
    messenger: parseChannelUrl("messenger", process.env.NEXT_PUBLIC_MESSENGER_URL),
  },
  salesEnabled: false,
  ledClaimsEnabled: true,
  pricing: PRICING,
};

export function hasAnyContactChannel(config: PublicConfig = publicConfig): boolean {
  return Object.values(config.contact).some((url) => url !== null);
}
