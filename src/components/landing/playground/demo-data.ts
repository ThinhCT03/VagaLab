/**
 * Fictional content for the storefront playground. Everything here is invented for the demo:
 * names, domains (reserved .example TLD), bank and phone numbers. It lives only in the browser
 * bundle and must never be imported by worker/ or used as a production fixture.
 */

import type { Locale } from "../../../lib/i18n";

export type FeatureId = "profile" | "redirect" | "vietqr" | "lost";

export type FeatureInfo = {
  id: FeatureId;
  index: string;
  label: string;
  /** Short label for the compact mobile selector. */
  short: string;
  /** One-line purpose shown in the desktop selector. */
  hint: string;
  title: string;
  description: string;
};

export const FEATURES: readonly FeatureInfo[] = [
  {
    id: "profile",
    index: "01",
    label: "Danh thiếp số",
    short: "Danh thiếp",
    hint: "Hồ sơ, liên kết và lưu danh bạ",
    title: "Một trang hồ sơ gọn gàng thay cho danh thiếp giấy.",
    description:
      "Người nhận chạm thẻ là thấy tên, chức danh, các liên kết quan trọng và nút lưu danh bạ dạng vCard. Thử đổi tên và chức danh của bạn bên dưới.",
  },
  {
    id: "redirect",
    index: "02",
    label: "Chuyển hướng",
    short: "Chuyển hướng",
    hint: "Đổi đích đến, thẻ giữ nguyên",
    title: "Đổi đích đến bất cứ lúc nào, chip giữ nguyên.",
    description:
      "Thẻ luôn mở cùng một đường dẫn cố định. Bạn chọn nơi đường dẫn đó chuyển tới trong trang quản lý: portfolio hôm nay, website ngày mai.",
  },
  {
    id: "vietqr",
    index: "03",
    label: "Chuyển khoản",
    short: "Chuyển khoản",
    hint: "Thông tin nhận tiền và VietQR",
    title: "Nhận chuyển khoản mà không cần đọc số tài khoản.",
    description:
      "Tùy chọn hiển thị ngân hàng, chủ tài khoản và mã VietQR trên hồ sơ. Người chuyển vẫn kiểm tra lại tên người nhận trong ứng dụng ngân hàng.",
  },
  {
    id: "lost",
    index: "04",
    label: "Báo mất",
    short: "Báo mất",
    hint: "Màn hình giúp người nhặt liên hệ",
    title: "Lỡ đánh rơi, thẻ chỉ còn hiện lời nhắn hoàn trả.",
    description:
      "Bật chế độ báo mất trong trang quản lý: hồ sơ được ẩn tạm thời, người nhặt chỉ thấy lời nhắn và nút gọi cho bạn. Tắt đi là hồ sơ cũ quay lại.",
  },
];

export type DemoProfile = { displayName: string; role: string };

export const DEMO_PROFILE: DemoProfile = { displayName: "Trần Minh An", role: "Kỹ sư phần cứng nhúng" };
const DEMO_PROFILE_EN: DemoProfile = { displayName: "Trần Minh An", role: "Embedded hardware engineer" };

export function demoProfile(locale: Locale): DemoProfile {
  return locale === "en" ? DEMO_PROFILE_EN : DEMO_PROFILE;
}

export const DEMO_BIO = {
  vi: "Thiết kế bo mạch và thiết bị IoT nhỏ gọn tại TP.HCM. Sẵn sàng cộng tác cho dự án phần cứng mở.",
  en: "Designing boards and compact IoT devices in Ho Chi Minh City. Open to open-hardware collaborations.",
} as const;

export type DemoLink = { label: string; hint: string; hintEn: string; kind: "portfolio" | "linkedin" | "github" | "zalo" };

export const DEMO_LINKS: readonly DemoLink[] = [
  { label: "Portfolio", hint: "Dự án phần cứng 2026", hintEn: "Hardware projects 2026", kind: "portfolio" },
  { label: "LinkedIn", hint: "Kinh nghiệm và kết nối", hintEn: "Experience and network", kind: "linkedin" },
  { label: "GitHub", hint: "Firmware và thư viện mở", hintEn: "Firmware and open libraries", kind: "github" },
  { label: "Zalo", hint: "Nhắn tin trực tiếp", hintEn: "Message me directly", kind: "zalo" },
];

export type DestinationId = "portfolio" | "website" | "social";

export type Destination = { id: DestinationId; label: string; labelEn: string; host: string; path: string; hint: string };

export const DESTINATIONS: readonly Destination[] = [
  { id: "portfolio", label: "Portfolio", labelEn: "Portfolio", host: "minhan.example", path: "/du-an", hint: "Dự án gần đây" },
  { id: "website", label: "Website studio", labelEn: "Studio website", host: "studio-minhan.example", path: "/", hint: "Dịch vụ và liên hệ" },
  { id: "social", label: "Trang mạng xã hội", labelEn: "Social profile", host: "social.example", path: "/@minhan.hw", hint: "Bài đăng mới nhất" },
];

export const DEMO_BANK = {
  bankName: { vi: "Ngân hàng Mẫu", en: "Sample Bank" },
  bankCode: { vi: "MẪU", en: "SAMPLE" },
  accountHolder: "TRAN MINH AN",
  accountMasked: "0123 •••• 6789",
} as const;

export const DEMO_LOST = {
  note: {
    vi: "Mình vừa làm rơi thẻ này. Bạn gọi giúp mình theo số bên dưới để hẹn chỗ nhận lại nhé.",
    en: "I just dropped this card. Please call me on the number below so we can arrange to meet.",
  },
  phoneMasked: "+84 9•• ••• 123",
} as const;

type FeatureCopy = Omit<FeatureInfo, "id" | "index">;

const FEATURES_EN: Record<FeatureId, FeatureCopy> = {
  profile: {
    label: "Digital business card",
    short: "Profile",
    hint: "Profile, links and save contact",
    title: "A tidy profile page instead of a paper business card.",
    description:
      "One tap shows your name, role, key links and a button to save your contact as a vCard. Try changing the name and role below.",
  },
  redirect: {
    label: "Redirect",
    short: "Redirect",
    hint: "Change the destination, keep the card",
    title: "Change the destination any time, the chip stays the same.",
    description:
      "The card always opens the same permanent link. On the management page you choose where that link leads: your portfolio today, your website tomorrow.",
  },
  vietqr: {
    label: "Bank transfer",
    short: "Transfer",
    hint: "Payment details and VietQR",
    title: "Receive a transfer without reading out an account number.",
    description:
      "Optionally show your bank, account holder and VietQR code on the profile. The sender still checks the recipient's name in their banking app.",
  },
  lost: {
    label: "Lost mode",
    short: "Lost",
    hint: "Helps a finder contact you",
    title: "If you drop the card, it only shows how to return it.",
    description:
      "Turn on Lost mode on the management page: your profile is hidden for a while and the finder sees only your note and a button to call you. Turn it off and the profile comes back.",
  },
};

const LOCALIZED_FEATURES: Record<Locale, readonly FeatureInfo[]> = {
  vi: FEATURES,
  en: FEATURES.map((feature) => ({ ...feature, ...FEATURES_EN[feature.id] })),
};

export function featuresFor(locale: Locale): readonly FeatureInfo[] {
  return LOCALIZED_FEATURES[locale];
}

const FEATURE_BY_ID = Object.fromEntries(FEATURES.map((f) => [f.id, f])) as Record<FeatureId, FeatureInfo>;
const DESTINATION_BY_ID = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d])) as Record<DestinationId, Destination>;

export function featureById(id: FeatureId): FeatureInfo {
  return FEATURE_BY_ID[id];
}

export function destinationById(id: DestinationId): Destination {
  return DESTINATION_BY_ID[id];
}
